const uploadBox = document.getElementById("uploadBox");
const fileInput = document.getElementById("fileInput");
const loader = document.getElementById("loader");
const uploadContent = uploadBox.querySelector(".upload-content");
const uploadBoxInner = uploadBox.querySelector(".upload-box-inner");
const resultImageContainer = document.getElementById("resultImage");
const secondaryProducts = document.getElementById("secondaryProducts");
const relatedSection = document.getElementById("relatedSection");
const relatedTitle = document.querySelector(".related-title");
const relatedGrid = document.querySelector(".related-grid");
const resultsContainer = document.getElementById("resultsContainer");
const uploadedImageDisplay = document.getElementById("uploadedImageDisplay");

const API_URL = "http://localhost:8000";

// ------------------ 
// RELACIONADOS: DRAG & CLICK
// ------------------ 
const loadMoreBtn = document.getElementById("loadMoreRelated");
const loadLessBtn = document.getElementById("loadLessRelated");

let isDown = false;
let startX;
let scrollLeft;

relatedGrid.addEventListener('mousedown', (e) => {
    isDown = true;
    relatedGrid.classList.add('active');
    startX = e.pageX - relatedGrid.offsetLeft;
    scrollLeft = relatedGrid.scrollLeft;
});

relatedGrid.addEventListener('mouseleave', () => {
    isDown = false;
});

relatedGrid.addEventListener('mouseup', () => {
    isDown = false;
});

relatedGrid.addEventListener('mousemove', (e) => {
    if (!isDown) return;
    e.preventDefault();
    const x = e.pageX - relatedGrid.offsetLeft;
    const walk = (x - startX) * 2; // Scroll speed
    relatedGrid.scrollLeft = scrollLeft - walk;
});

// Navigation buttons
loadMoreBtn.addEventListener("click", () => {
    const items = relatedGrid.querySelectorAll(".item");
    if (items.length === 0) return;
    const itemWidth = items[0].offsetWidth + 10;
    relatedGrid.scrollBy({
        left: itemWidth * 4,
        behavior: 'smooth'
    });
});

loadLessBtn.addEventListener("click", () => {
    const items = relatedGrid.querySelectorAll(".item");
    if (items.length === 0) return;
    const itemWidth = items[0].offsetWidth + 10;
    relatedGrid.scrollBy({
        left: -(itemWidth * 4),
        behavior: 'smooth'
    });
});

// Reset logic
const resetButton = document.getElementById("resetButton");
resetButton.addEventListener("click", () => {
    window.location.reload();
});

uploadBox.addEventListener("click", () => {
    fileInput.click();
});

fileInput.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    console.log("Archivo seleccionado:", file.name);

    // Show preview
    const reader = new FileReader();
    reader.onload = (e) => {
        uploadedImageDisplay.src = e.target.result;
        console.log("Preview local generado");
    };
    reader.readAsDataURL(file);

    // Start Animation
    uploadContent.style.opacity = "0";
    setTimeout(() => {
        uploadContent.classList.add("hidden");
        loader.classList.remove("hidden");
        uploadBox.classList.add("loading");
    }, 400);

    // Call Backend
    const formData = new FormData();
    formData.append("file", file);

    try {
        console.log("Enviando a backend...");
        const response = await fetch(`${API_URL}/upload`, {
            method: "POST",
            body: formData
        });

        if (!response.ok) throw new Error("Upload failed");
        const results = await response.json();
        console.log("Resultados recibidos:", results.length);

        // Finish Animation after at least 2s (to match CSS)
        setTimeout(() => {
            loader.classList.add("circle");

            setTimeout(() => {
                displayResults(results);
                
                uploadBoxInner.style.opacity = "0";
                setTimeout(() => {
                    uploadBox.classList.add("hidden");
                    resultImageContainer.classList.remove("hidden");
                    secondaryProducts.classList.remove("hidden");
                    
                    const footerLogoImg = document.querySelector(".bleeding-logo");
                    if (footerLogoImg) {
                        footerLogoImg.classList.add("evaporate");
                        setTimeout(() => {
                            footerLogoImg.parentElement.remove();
                        }, 1000);
                    }
                    
                    setTimeout(() => {
                        resultImageContainer.classList.add("show");
                        secondaryProducts.classList.add("show");
                        relatedSection.classList.remove("hidden");
                        setTimeout(() => {
                            relatedTitle.style.opacity = "1";
                            relatedGrid.style.opacity = "1";
                        }, 500);
                    }, 50);
                }, 400);
            }, 600);
        }, 2000);

    } catch (error) {
        console.error("Error:", error);
        alert("Error al procesar la imagen.");
        window.location.reload();
    }
});

function displayResults(results) {
    // Top 5 to secondaryProducts
    resultsContainer.innerHTML = "";
    results.slice(0, 5).forEach(res => {
        const item = document.createElement("div");
        item.className = "product-item";
        item.innerHTML = `
            <div class="product-img" style="background-image: url('${API_URL}/images/products/${res.product_asset_id}')">
                <span class="product-title">${res.description || res.product_asset_id}</span>
            </div>
        `;
        resultsContainer.appendChild(item);
    });

    // Next 10 to relatedGrid
    relatedGrid.innerHTML = "";
    results.slice(5, 15).forEach(res => {
        const item = document.createElement("div");
        item.className = "item";
        item.style.backgroundImage = `url('${API_URL}/images/products/${res.product_asset_id}')`;
        item.style.backgroundSize = "cover";
        item.style.backgroundPosition = "center";
        item.title = res.description || res.product_asset_id;
        relatedGrid.appendChild(item);
    });
}
