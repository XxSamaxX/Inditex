# Zara Visual Search — Image Retrieval Pipeline

**HackUDC — Inditex Computer Vision Challenge · Final score: 59.55%**

High-performance visual search system for e-commerce, built for the Inditex/Zara challenge at HackUDC. Given a photo of a model wearing several garments (*bundle*), the system retrieves the matching standalone products from a catalog of ~27,000 items using high-precision vector embeddings.

> **Note:** the datasets and image assets used in this project were provided by Inditex exclusively for the hackathon challenge and are not distributed here for general use.

## How it works

```
Bundle image ──► Preprocessing ──► SigLIP encoder ──► Embedding
                                                          │
Catalog (27k) ──► Precomputed embeddings ──► Cosine similarity ranking
                                                          │
                                        Business-rule post-processing ──► Top-K results
```

## 1. Model architecture

The core of the system is **SigLIP** (`google/siglip-so400m-patch14-384`), a vision-language model specialized in aligning images with text and concepts.

### Model soups (weight-space interpolation)

Instead of a single fine-tuned checkpoint, the final model is a weighted average of several *soups* — mathematical averages of checkpoint weights across training epochs:

| Soup | Epochs averaged | Weight in final model |
|------|-----------------|-----------------------|
| Master | 10, 12, 14, 16, 18, 20 | 60% |
| Triangle | 8, 13, 18 | 20% |
| Late | 16–20 | 20% |

Averaging weights in parameter space smooths the loss surface and improves generalization to unseen garments — this technique alone was key to reaching the final score.

## 2. Key optimizations

**Metadata-aware re-ranking.** A post-processing layer applies Inditex product-code business rules on top of the AI ranking:

1. **Exact match** — if the product code extracted from the URL matches, the item is forced to Top-1.
2. **Family match** — if the first 7 digits (family/model) match, the item receives a relevance boost.

**Letterboxing preprocessing.** All images are padded to 512×512 with `RGB(245, 245, 245)`, preserving the original aspect ratio and avoiding the distortions that confuse vision transformers.

## 3. Running it locally

### Requirements

- Python 3.10+
- NVIDIA GPU (recommended — inference under 100 ms)
- Challenge datasets (provided by Inditex to participants)

### Setup

```bash
python3 -m venv venv
source venv/bin/activate

# CUDA build of PyTorch
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu121
pip install transformers fastapi uvicorn pillow numpy pandas
```

### Run

```bash
# Backend (model + API) — loads the model on GPU and precomputes search dictionaries
python -u backend.py

# Frontend (in a second terminal)
cd code
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

## 4. Expected data layout

```
dataset/
├── products/                  # catalog images
└── bundles/                   # model (bundle) images
siglip_SOUP_master.pth         # interpolated model weights
cache_SOUP_master.npz          # precomputed catalog embeddings (27k items)
*.csv                          # mapping and description datasets
```

## Tech stack

`Python` · `PyTorch` · `SigLIP (Transformers)` · `FastAPI` · `NumPy / Pandas` · `Vanilla JS frontend`

---

*Built by [Samuel Otero Agraso](https://github.com/XxSamaxX) for the Inditex Computer Vision Challenge at HackUDC.*
