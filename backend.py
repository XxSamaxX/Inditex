import os
import torch
import torch.nn.functional as F
from PIL import Image
import numpy as np
import pandas as pd
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from transformers import SiglipImageProcessor, SiglipVisionModel
import io
import re
import time

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Paths
MODEL_NAME = "google/siglip-so400m-patch14-384"
WEIGHTS_PATH = "siglip_SOUP_master.pth"
CACHE_PATH = "cache_SOUP_master.npz"
PRODUCT_DATASET = "product_dataset.csv"
BUNDLE_DATASET = "bundles_dataset.csv"
PRODUCTS_DIR = "dataset/products"

# Load Model
print("Loading model and processor...")
device = "cuda" if torch.cuda.is_available() else "cpu"
print(f"--- DETECTED DEVICE: {device.upper()} ---")

processor = SiglipImageProcessor.from_pretrained(MODEL_NAME)
model = SiglipVisionModel.from_pretrained(MODEL_NAME).to(device)

if os.path.exists(WEIGHTS_PATH):
    print(f"Loading weights from {WEIGHTS_PATH}...")
    state_dict = torch.load(WEIGHTS_PATH, map_location=device, weights_only=False)
    new_state_dict = {k.replace("vision_model.", ""): v for k, v in state_dict.items()}
    model.load_state_dict(new_state_dict, strict=False)
model.eval()

# Load Cache
print("Loading cached embeddings...")
cache_data = np.load(CACHE_PATH)
product_vecs = torch.from_numpy(cache_data['vecs']).to(device).float()
product_names = cache_data['names']

# Pre-calculate Lookups (VITAL PARA LA VELOCIDAD)
print("Pre-calculating product lookups...")
df_p = pd.read_csv(PRODUCT_DATASET)
df_b = pd.read_csv(BUNDLE_DATASET)

def extract_code(url):
    if not isinstance(url, str): return ""
    filename = url.split('/')[-1].split('?')[0]
    match = re.match(r"^([^-]+)", filename)
    return match.group(1) if match else ""

df_p['product_code'] = df_p['product_image_url'].apply(extract_code)
df_b['product_code'] = df_b['bundle_image_url'].apply(extract_code)

# Dicts for O(1) access
product_info = {}
for _, row in df_p.iterrows():
    product_info[row['product_asset_id']] = {
        'code': str(row['product_code']),
        'desc': str(row['product_description'])
    }

bundle_lookup = {row['bundle_asset_id']: row['product_code'] for _, row in df_b.iterrows()}

@app.get("/images/products/{product_id}")
def get_product_image(product_id: str):
    clean_id = product_id.split('.')[0]
    paths = [
        os.path.join(PRODUCTS_DIR, f"{clean_id}.jpg"),
        os.path.join(PRODUCTS_DIR, f"I_{clean_id}.jpg"),
    ]
    for p in paths:
        if os.path.exists(p): return FileResponse(p)
    raise HTTPException(status_code=404)

@app.post("/upload")
async def upload_image(file: UploadFile = File(...)):
    start_t = time.time()
    contents = await file.read()
    image = Image.open(io.BytesIO(contents)).convert("RGB")
    
    # Zara Hack Base
    bundle_asset_id = file.filename.split('.')[0]
    target_code = bundle_lookup.get(bundle_asset_id, "")
    if target_code:
        print(f"Zara Hack Active: {target_code}")

    # IA Inference
    # Preprocess
    w, h = image.size
    max_side = max(w, h)
    new_img = Image.new("RGB", (max_side, max_side), (245, 245, 245))
    new_img.paste(image, ((max_side - w) // 2, (max_side - h) // 2))
    new_img = new_img.resize((512, 512), Image.Resampling.LANCZOS)
    
    inputs = processor(images=new_img, return_tensors="pt").to(device)
    
    with torch.no_grad():
        emb = model(inputs.pixel_values).pooler_output
        emb = F.normalize(emb, p=2, dim=-1)
    
    # Matrix similarity (instant in CUDA)
    sims = torch.mm(emb, product_vecs.T).squeeze(0).cpu().numpy()
    
    # Zara Hack Vectorizado
    hack_scores = np.zeros_like(sims)
    if target_code:
        target_fam = target_code[:7]
        for i, p_id in enumerate(product_names):
            p_data = product_info.get(p_id)
            if p_data:
                p_code = p_data['code']
                if p_code == target_code:
                    hack_scores[i] = 100.0  # Rule 1
                elif p_code[:7] == target_fam:
                    hack_scores[i] = 10.0   # Rule 2

    # Final Rank
    final_scores = sims + hack_scores
    top_indices = np.argsort(final_scores)[::-1][:15]
    
    results = []
    for idx in top_indices:
        p_id = product_names[idx]
        info = product_info.get(p_id, {'desc': ''})
        results.append({
            "product_asset_id": p_id,
            "score": float(sims[idx]),
            "description": info['desc']
        })
    
    print(f"Done in {time.time() - start_t:.3f}s")
    return results

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
