import { formatCurrency } from './renderer.js';
import { initializeCustomDropdowns, updateCustomDropdownValue } from './ui/custom-dropdown.js';

export function init(appSettings, currentUser, addListener) {
    console.log("Product management script initialized.");
    const productForm = document.getElementById('product-form');
    const categoryForm = document.getElementById('category-form');
    if (!productForm || !categoryForm) return;

    // --- الربط بعناصر الواجهة ---
    const productTypeRadios = document.querySelectorAll('input[name="product-type"]');
    const standardPriceGroup = document.getElementById('standard-price-group');
    const variantsSection = document.getElementById('variants-section');
    const variantsContainer = document.getElementById('variants-container');
    const addVariantBtn = document.getElementById('add-variant-btn');
    const productsTableBody = document.querySelector('#products-table tbody');
    const categoriesTableBody = document.querySelector('#categories-table tbody');
    const imageUploadBtn = document.getElementById('image-upload-btn');
    const imagePreview = document.getElementById('image-preview');
    const clearFormBtn = document.getElementById('clear-form-btn');
    const productIdInput = document.getElementById('product-id');
    const nameInput = document.getElementById('name');
    const priceInput = document.getElementById('price');
    const costPriceInput = document.getElementById('cost_price');
    const stockInput = document.getElementById('stock');
    const barcodeInput = document.getElementById('barcode');
    const shortcutInput = document.getElementById('shortcut_key');
    const categoryIdInput = document.getElementById('category-id');
    const displayImageRadio = document.getElementById('display-image');
    const displayIconRadio = document.getElementById('display-icon');
    const imageUploadSection = document.getElementById('image-upload-section');
    const iconSelectionSection = document.getElementById('icon-selection-section');
    const productIconInput = document.getElementById('product-icon');
    const iconPreview = document.getElementById('icon-preview');
    const iconSuggestionsDiv = document.getElementById('icon-suggestions');
    const importProductsBtn = document.getElementById('import-products-btn');
    const exportProductsBtn = document.getElementById('export-products-btn');
    const downloadProductsTemplateBtn = document.getElementById('download-products-template-btn');
    const categoryNameInput = document.getElementById('category-name');
    const categoryIdToEditInput = document.getElementById('category-id-to-edit');
    const clearCategoryFormBtn = document.getElementById('clear-category-form-btn');
    const searchInput = document.getElementById('product-search-input');
    const sortButtons = document.querySelectorAll('.sort-btn');
    const prevPageBtn = document.getElementById('prev-page-btn');
    const nextPageBtn = document.getElementById('next-page-btn');
    const pageInfoSpan = document.getElementById('page-info');
    const prevCatPageBtn = document.getElementById('prev-cat-page-btn');
    const nextCatPageBtn = document.getElementById('next-cat-page-btn');
    const catPageInfoSpan = document.getElementById('cat-page-info');
    const productModal = document.getElementById('product-modal');
    const addNewProductBtn = document.getElementById('add-new-product-btn');
    const closeProductModalBtn = document.getElementById('close-product-modal-btn');
    const productFormTitle = document.getElementById('product-form-title');
    const addCategoryQuickBtn = document.getElementById('add-category-quick-btn');
    const priceUnitLabels = document.querySelectorAll('.price-unit-label');

    let productsOnCurrentPage = [];
    let categoriesOnCurrentPage = [];
    let selectedImagePath = null;
    let selectedIconName = null;
    let isImageDisplayType = true;
    const itemsPerPage = 10;
    let currentProductPage = 1;
    let totalProductPages = 1;
    let currentCatPage = 1;
    let totalCatPages = 1;
    
    const iconLibrary = [
        { name: "برجر", iconClass: "fa-burger" }, { name: "شاي", iconClass: "fa-mug-hot" },
        { name: "قهوة", iconClass: "fa-coffee" }, { name: "بيتزا", iconClass: "fa-pizza-slice" },
        { name: "ساندويتش", iconClass: "fa-sandwich" }, { name: "مشروب غازي", iconClass: "fa-soda" },
        { name: "ماء", iconClass: "fa-water" }, { name: "دجاج", iconClass: "fa-drumstick-bite" },
        { name: "سمك", iconClass: "fa-fish" }, { name: "خضروات", iconClass: "fa-carrot" },
        { name: "فواكه", iconClass: "fa-apple-whole" }, { name: "حلويات", iconClass: "fa-cookie-bite" },
        { name: "كيك", iconClass: "fa-cake-candles" }, { name: "خبز", iconClass: "fa-bread-slice" },
        { name: "حليب", iconClass: "fa-milk" }, { name: "آيس كريم", iconClass: "fa-ice-cream" },
        { name: "إفطار", iconClass: "fa-egg" }, { name: "عشاء", iconClass: "fa-utensils" },
        { name: "مشروب", iconClass: "fa-glass-water" }, { name: "طبق", iconClass: "fa-plate-wheat" }
    ];

    function openProductModal() { productModal.style.display = 'flex'; }
    function closeProductModal() { productModal.style.display = 'none'; }

    function updateFormForProductType(type) {
        priceUnitLabels.forEach(label => {
            if (type === 'weighted') {
                label.textContent = '(للكيلو)';
            } else {
                label.textContent = '(للقطعة)';
            }
        });

        if (type === 'variant') {
            standardPriceGroup.style.display = 'none';
            priceInput.required = false;
            variantsSection.style.display = 'block';
        } else { // For 'standard' and 'weighted'
            standardPriceGroup.style.display = 'block';
            priceInput.required = true;
            variantsSection.style.display = 'none';
        }
    }

    function addVariantRow(variant = {}) {
        const variantRow = document.createElement('div');
        variantRow.className = 'variant-row form-grid-columns';
        variantRow.innerHTML = `
            <input type="hidden" class="variant-id" value="${variant.id || ''}">
            <div class="form-group"><label>اسم الحجم</label><input type="text" class="variant-name" placeholder="مثال: صغير" value="${variant.name || ''}" required></div>
            <div class="form-group"><label>سعر البيع</label><input type="number" class="variant-price" placeholder="0.00" step="0.01" value="${variant.price || ''}" required></div>
            <div class="form-group"><label>سعر التكلفة</label><input type="number" class="variant-cost-price" placeholder="0.00" step="0.01" value="${variant.cost_price || ''}"></div>
            <div class="form-group"><label>الباركود (اختياري)</label><input type="text" class="variant-barcode" value="${variant.barcode || ''}"></div>
            <div class="form-actions"><button type="button" class="btn btn-danger delete-variant-btn"><i class="fa-solid fa-trash"></i></button></div>
        `;
        variantsContainer.appendChild(variantRow);
    }
    
    variantsContainer.addEventListener('click', (e) => {
        if (e.target.closest('.delete-variant-btn')) {
            e.target.closest('.variant-row').remove();
        }
    });
    
    addVariantBtn.addEventListener('click', () => addVariantRow());
    
    productTypeRadios.forEach(radio => {
        radio.addEventListener('change', (e) => updateFormForProductType(e.target.value));
    });

    async function fetchAndRenderProducts() {
        try {
            const sortParts = (document.querySelector('.sort-btn.active')?.dataset.sortBy || 'name-asc').split('-');
            const sortBy = sortParts[0];
            const sortDirection = (sortParts[1] || 'asc').toUpperCase();
            const result = await window.api.getProducts({
                page: currentProductPage, limit: itemsPerPage,
                searchTerm: searchInput.value, sortBy: sortBy, sortDirection: sortDirection
            });
            if (result.success) {
                productsOnCurrentPage = result.products;
                totalProductPages = Math.ceil(result.totalCount / itemsPerPage) || 1;
                renderProductsTable(result.products);
                updateProductsPaginationUI(result.totalCount);
            } else { throw new Error(result.message || 'Failed to fetch products'); }
        } catch (error) {
            console.error('Error loading products:', error);
            Swal.fire('خطأ!', 'فشل تحميل قائمة المنتجات.', 'error');
        }
    }

    async function fetchAndRenderCategories() {
        try {
            const result = await window.api.getCategories({ page: currentCatPage, limit: 5 });
            if (result.success) {
                categoriesOnCurrentPage = result.categories;
                totalCatPages = Math.ceil(result.totalCount / 5) || 1;
                renderCategoriesTable(result.categories);
                updateCategoriesPaginationUI(result.totalCount);
            } else { throw new Error(result.message || 'Failed to fetch categories'); }
        } catch (error) {
            console.error('Error loading categories:', error);
            Swal.fire('خطأ!', 'فشل تحميل قائمة الفئات.', 'error');
        }
    }

    async function loadCategoryDropdown(selectCategoryId = null) {
        try {
            const result = await window.api.getCategories({limit: 0});
            if (result.success) {
                renderCategoryDropdown(result.categories);
                if (selectCategoryId) {
                    updateCustomDropdownValue('category-id', selectCategoryId);
                }
            }
        } catch (error) { console.error('Error loading category dropdown:', error); }
    }

    function renderProductsTable(products) {
        productsTableBody.innerHTML = '';
        if (products.length === 0) {
            productsTableBody.innerHTML = `<tr><td colspan="9" style="text-align: center;">لا توجد منتجات لعرضها.</td></tr>`;
            return;
        }
        products.forEach(product => {
            const row = document.createElement('tr');
            let displayHtml = product.icon_name ? `<div class="product-icon-display"><i class="fa-solid ${product.icon_name}"></i></div>`
                : product.image_path ? `<img src="${product.image_path}" alt="${product.name}" class="product-thumb" onerror="this.onerror=null;this.src='https://placehold.co/50x50/f0f4f8/1e293b?text=?';">`
                : `<img src="https://placehold.co/50x50/f0f4f8/1e293b?text=${product.name.charAt(0)}" alt="${product.name}" class="product-thumb">`;
            
            let priceDisplay;
            switch(product.product_type) {
                case 'variant':
                    priceDisplay = 'متعدد الأسعار';
                    break;
                case 'weighted':
                    priceDisplay = `${formatCurrency(product.price)} / كيلو`;
                    break;
                default: // standard
                    priceDisplay = formatCurrency(product.price);
            }

            row.innerHTML = `
                <td>${displayHtml}</td>
                <td>${product.name}</td>
                <td>${priceDisplay}</td>
                <td>${formatCurrency(product.cost_price || 0)}</td>
                <td>${product.category_name || '-'}</td>
                <td>${product.shortcut_key || '-'}</td>
                <td>${product.stock ?? '∞'}</td>
                <td>${product.barcode || '-'}</td>
                <td class="actions-cell">
                    <button class="btn btn-secondary edit-btn" data-id="${product.id}">تعديل</button>
                    <button class="btn btn-danger delete-btn" data-id="${product.id}">حذف</button>
                </td>`;
            productsTableBody.appendChild(row);
        });
    }

    function renderCategoriesTable(categories) {
        categoriesTableBody.innerHTML = '';
        if (categories.length === 0) {
            categoriesTableBody.innerHTML = `<tr><td colspan="2" style="text-align: center;">لا توجد فئات لعرضها.</td></tr>`;
            return;
        }
        categories.forEach(category => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${category.name}</td>
                <td class="actions-cell">
                    <button class="btn btn-secondary edit-category-btn" data-id="${category.id}">تعديل</button>
                    <button class="btn btn-danger delete-category-btn" data-id="${category.id}">حذف</button>
                </td>`;
            categoriesTableBody.appendChild(row);
        });
    }
    
    function renderCategoryDropdown(categories) {
        const wrapper = categoryIdInput.closest('.custom-select-wrapper');
        if (wrapper) {
            const oldSelected = wrapper.querySelector('.select-selected');
            const oldItems = wrapper.querySelector('.select-items');
            if (oldSelected) oldSelected.remove();
            if (oldItems) oldItems.remove();
        }
        categoryIdInput.innerHTML = '<option value="">-- اختر فئة --</option>';
        categories.forEach(category => {
            const option = document.createElement('option');
            option.value = category.id;
            option.textContent = category.name;
            categoryIdInput.appendChild(option);
        });
        initializeCustomDropdowns();
    }

    function updateProductsPaginationUI(totalCount) {
        pageInfoSpan.textContent = `صفحة ${totalCount > 0 ? currentProductPage : 0} من ${totalProductPages}`;
        prevPageBtn.disabled = currentProductPage === 1 || totalCount === 0;
        nextPageBtn.disabled = currentProductPage === totalProductPages || totalCount === 0;
    }

    function updateCategoriesPaginationUI(totalCount) {
        catPageInfoSpan.textContent = `صفحة ${totalCount > 0 ? currentCatPage : 0} من ${totalCatPages}`;
        prevCatPageBtn.disabled = currentCatPage === 1 || totalCount === 0;
        nextCatPageBtn.disabled = currentCatPage === totalCatPages || totalCount === 0;
    }
    
    function clearForm() {
        productForm.reset();
        productIdInput.value = '';
        updateCustomDropdownValue('category-id', '');
        document.getElementById('display-image').checked = true;
        imageUploadSection.style.display = 'block';
        iconSelectionSection.style.display = 'none';
        imagePreview.style.display = 'none';
        imagePreview.src = '';
        selectedImagePath = null;
        productIconInput.value = '';
        iconPreview.innerHTML = `<i class="fa-solid fa-question-circle"></i>`;
        selectedIconName = null;
        isImageDisplayType = true;
        productForm.querySelector('button[type="submit"]').textContent = 'حفظ المنتج';
        productFormTitle.textContent = 'إضافة منتج جديد';
        variantsContainer.innerHTML = '';
        document.getElementById('type-standard').checked = true;
        updateFormForProductType('standard');
    }

    async function populateForm(id) {
        try {
            const result = await window.api.getProductById(parseInt(id));
            if (!result.success) {
                Swal.fire('خطأ!', result.message || 'فشل في جلب بيانات المنتج.', 'error');
                return;
            }
            const product = result.product;
            
            clearForm();
            
            productIdInput.value = product.id;
            nameInput.value = product.name;
            stockInput.value = product.stock ?? '';
            barcodeInput.value = product.barcode || '';
            shortcutInput.value = product.shortcut_key || '';
            updateCustomDropdownValue('category-id', product.category_id || '');
            const productType = product.product_type || 'standard';
            document.getElementById(`type-${productType}`).checked = true;
            updateFormForProductType(productType);

            if (productType === 'variant') {
                priceInput.value = '';
                costPriceInput.value = '';
                if(product.variants && product.variants.length > 0){
                    product.variants.forEach(addVariantRow);
                }
            } else { // For 'standard' and 'weighted'
                priceInput.value = product.price;
                costPriceInput.value = product.cost_price || '';
            }

            if (product.icon_name) {
                displayIconRadio.checked = true;
                imageUploadSection.style.display = 'none';
                iconSelectionSection.style.display = 'block';
                productIconInput.value = product.icon_name;
                iconPreview.innerHTML = `<i class="fa-solid ${product.icon_name}"></i>`;
                selectedIconName = product.icon_name;
                isImageDisplayType = false;
            } else if (product.image_path) {
                displayImageRadio.checked = true;
                imageUploadSection.style.display = 'block';
                iconSelectionSection.style.display = 'none';
                const fullImagePath = `file://${window.api.getImagesPath()}/${product.image_path}`;
                imagePreview.src = fullImagePath;
                imagePreview.style.display = 'block';
                selectedImagePath = product.image_path;
                isImageDisplayType = true;
            } else {
                displayImageRadio.checked = true;
                imageUploadSection.style.display = 'block';
                iconSelectionSection.style.display = 'none';
            }
            productForm.querySelector('button[type="submit"]').textContent = 'تحديث المنتج';
            productFormTitle.textContent = 'تعديل منتج';
            openProductModal();

        } catch (error) {
            console.error("Failed to populate form:", error);
            Swal.fire('خطأ!', 'حدث خطأ غير متوقع أثناء تحميل بيانات المنتج.', 'error');
        }
    }
    
    function clearCategoryForm() {
        categoryForm.reset();
        categoryIdToEditInput.value = '';
        categoryForm.querySelector('button[type="submit"]').textContent = 'حفظ الفئة';
    }

    function populateCategoryForm(id) {
        const category = categoriesOnCurrentPage.find(c => c.id === parseInt(id));
        if (!category) return;
        categoryIdToEditInput.value = category.id;
        categoryNameInput.value = category.name;
        categoryForm.querySelector('button[type="submit"]').textContent = 'تحديث الفئة';
    }

    productForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const productType = document.querySelector('input[name="product-type"]:checked').value;
        
        const productData = {
            id: productIdInput.value ? parseInt(productIdInput.value) : null,
            name: nameInput.value,
            product_type: productType,
            price: parseFloat(priceInput.value) || 0,
            cost_price: parseFloat(costPriceInput.value) || 0,
            stock: stockInput.value ? parseInt(stockInput.value) : null,
            barcode: barcodeInput.value.trim() || null,
            shortcut_key: shortcutInput.value.trim().toLowerCase() || null,
            category_id: categoryIdInput.value ? parseInt(categoryIdInput.value) : null,
            image_path: isImageDisplayType ? selectedImagePath : null,
            icon_name: !isImageDisplayType ? selectedIconName : null,
            variants: []
        };

        if (productType === 'variant') {
            const variantRows = variantsContainer.querySelectorAll('.variant-row');
            if (variantRows.length === 0) {
                Swal.fire('خطأ!', 'يجب إضافة حجم واحد على الأقل للمنتج متعدد الأحجام.', 'error');
                return;
            }
            for (const row of variantRows) {
                const name = row.querySelector('.variant-name').value.trim();
                const price = parseFloat(row.querySelector('.variant-price').value);
                const cost_price = parseFloat(row.querySelector('.variant-cost-price').value) || 0;
                if (!name || isNaN(price) || price < 0) {
                    Swal.fire('خطأ!', 'كل حجم يجب أن يحتوي على اسم وسعر بيع صالح.', 'error');
                    return;
                }
                productData.variants.push({
                    id: row.querySelector('.variant-id').value ? parseInt(row.querySelector('.variant-id').value) : null,
                    name: name,
                    price: price,
                    cost_price: cost_price,
                    barcode: row.querySelector('.variant-barcode').value.trim() || null
                });
            }
             // For variant products, main price is often set to 0 or the price of the first variant. Let's clear it.
            productData.price = 0;
            productData.cost_price = 0;

        } else { // For 'standard' and 'weighted'
             if (!productData.name.trim()) { Swal.fire('خطأ!', 'اسم المنتج مطلوب.', 'error'); return; }
             if (isNaN(productData.price) || productData.price < 0) { Swal.fire('خطأ!', 'سعر البيع يجب أن يكون رقمًا موجبًا.', 'error'); return; }
        }

        try {
            const result = productData.id ? await window.api.updateProduct(productData) : await window.api.addProduct(productData);
            if (result.success) {
                Swal.fire({ icon: 'success', title: 'تم الحفظ بنجاح!', timer: 1500, showConfirmButton: false });
                closeProductModal();
                await fetchAndRenderProducts();
            } else { Swal.fire('خطأ!', `حدث خطأ: ${result.message || 'تأكد أن الباركود أو مفتاح الاختصار غير مكرر.'}`, 'error'); }
        } catch (error) {
            console.error('Product save failed:', error);
            Swal.fire('خطأ!', 'حدث خطأ غير متوقع أثناء حفظ المنتج.', 'error');
        }
    });
    
    categoryForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const categoryName = categoryNameInput.value.trim();
        const categoryId = categoryIdToEditInput.value ? parseInt(categoryIdToEditInput.value) : null;
        if (!categoryName) { Swal.fire('خطأ!', 'اسم الفئة مطلوب.', 'error'); return; }
        try {
            const result = categoryId ? await window.api.updateCategory({ id: categoryId, name: categoryName }) : await window.api.addCategory(categoryName);
            if (result.success) {
                Swal.fire({ icon: 'success', title: 'تم الحفظ بنجاح!', timer: 1500, showConfirmButton: false });
                clearCategoryForm();
                await fetchAndRenderCategories();
                await loadCategoryDropdown();
            } else { Swal.fire('خطأ!', `حدث خطأ: ${result.message || 'تأكد أن اسم الفئة غير مكرر.'}`, 'error'); }
        } catch (error) {
            console.error('Category save failed:', error);
            Swal.fire('خطأ!', 'حدث خطأ غير متوقع أثناء حفظ الفئة.', 'error');
        }
    });

    productsTableBody.addEventListener('click', async (e) => {
        const target = e.target.closest('button');
        if (!target) return;
        const id = target.dataset.id;
        if (target.classList.contains('edit-btn')) {
            await populateForm(id);
        } else if (target.classList.contains('delete-btn')) {
            const result = await Swal.fire({ title: 'هل أنت متأكد؟', text: "لن تتمكن من استرجاعه!", icon: 'warning', showCancelButton: true, confirmButtonText: 'نعم، احذفه!', cancelButtonText: 'إلغاء' });
            if (result.isConfirmed) {
                const deleteResult = await window.api.deleteProduct(parseInt(id));
                if (deleteResult.success) {
                    Swal.fire('تم الحذف!', 'تم حذف المنتج.', 'success');
                    await fetchAndRenderProducts();
                } else { Swal.fire('خطأ!', deleteResult.message || 'فشل حذف المنتج.', 'error'); }
            }
        }
    });

    categoriesTableBody.addEventListener('click', async (e) => {
        const target = e.target.closest('button');
        if (!target) return;
        const id = target.dataset.id;
        if (target.classList.contains('edit-category-btn')) {
            populateCategoryForm(id);
        } else if (target.classList.contains('delete-category-btn')) {
            const result = await Swal.fire({ title: 'هل أنت متأكد؟', text: "لن تتمكن من استرجاع الفئة!", icon: 'warning', showCancelButton: true, confirmButtonText: 'نعم، احذفها!', cancelButtonText: 'إلغاء' });
            if (result.isConfirmed) {
                const deleteResult = await window.api.deleteCategory(parseInt(id));
                if (deleteResult.success) {
                    Swal.fire('تم الحذف!', 'تم حذف الفئة.', 'success');
                    await fetchAndRenderCategories();
                    await loadCategoryDropdown();
                    await fetchAndRenderProducts();
                } else {
                    Swal.fire('خطأ!', deleteResult.message || 'فشل حذف الفئة.', 'error');
                }
            }
        }
    });

    searchInput.addEventListener('input', () => {
        currentProductPage = 1;
        fetchAndRenderProducts();
    });

    sortButtons.forEach(button => {
        button.addEventListener('click', (e) => {
            sortButtons.forEach(btn => btn.classList.remove('active'));
            e.currentTarget.classList.add('active');
            currentProductPage = 1;
            fetchAndRenderProducts();
        });
    });

    prevPageBtn.addEventListener('click', () => {
        if (currentProductPage > 1) {
            currentProductPage--;
            fetchAndRenderProducts();
        }
    });

    nextPageBtn.addEventListener('click', () => {
        if (currentProductPage < totalProductPages) {
            currentProductPage++;
            fetchAndRenderProducts();
        }
    });
    
    prevCatPageBtn.addEventListener('click', () => {
        if (currentCatPage > 1) {
            currentCatPage--;
            fetchAndRenderCategories();
        }
    });

    nextCatPageBtn.addEventListener('click', () => {
        if (currentCatPage < totalCatPages) {
            currentCatPage++;
            fetchAndRenderCategories();
        }
    });
    
    imageUploadBtn.addEventListener('click', async () => {
        if (!isImageDisplayType) { Swal.fire('تنبيه', 'الرجاء اختيار "صورة" كنوع عرض المنتج أولاً.', 'info'); return; }
        const result = await window.api.selectImage();
        if (result.success) {
            selectedImagePath = result.path;
            imagePreview.src = result.fullPath;
            imagePreview.style.display = 'block';
            selectedIconName = null;
        }
    });

    clearFormBtn.addEventListener('click', clearForm);
    clearCategoryFormBtn.addEventListener('click', clearCategoryForm);

    importProductsBtn.addEventListener('click', async () => {
        const result = await window.api.importProductsFromExcel();
        if (result.success) {
            Swal.fire('تم الاستيراد!', `تم استيراد ${result.count} منتج بنجاح.`, 'success');
            await fetchAndRenderProducts();
            await fetchAndRenderCategories();
        } else {
            Swal.fire('خطأ في الاستيراد', result.message || 'فشل استيراد المنتجات.', 'error');
        }
    });

    exportProductsBtn.addEventListener('click', async () => {
        const result = await window.api.exportProductsToExcel();
        if (result.success) {
            Swal.fire('تم التصدير!', `تم تصدير المنتجات إلى: ${result.path}`, 'success');
        } else {
            Swal.fire('خطأ في التصدير', result.message || 'فشل تصدير المنتجات.', 'error');
        }
    });

    downloadProductsTemplateBtn.addEventListener('click', async () => {
        const result = await window.api.downloadProductsTemplate();
        if (result.success) {
            Swal.fire('تم التحميل!', `تم تحميل القالب إلى: ${result.path}`, 'success');
        } else {
            Swal.fire('خطأ في التحميل', result.message || 'فشل تحميل القالب.', 'error');
        }
    });

    displayImageRadio.addEventListener('change', () => {
        isImageDisplayType = true;
        imageUploadSection.style.display = 'block';
        iconSelectionSection.style.display = 'none';
        selectedIconName = null;
    });

    displayIconRadio.addEventListener('change', () => {
        isImageDisplayType = false;
        imageUploadSection.style.display = 'none';
        iconSelectionSection.style.display = 'block';
        selectedImagePath = null;
    });

    if (productIconInput && iconSuggestionsDiv && iconPreview) {
        productIconInput.addEventListener('input', () => {
            const searchTerm = productIconInput.value.trim().toLowerCase();
            iconSuggestionsDiv.innerHTML = '';
            if (searchTerm.length > 0) {
                const filteredIcons = iconLibrary.filter(icon => icon.name.toLowerCase().includes(searchTerm) || icon.iconClass.toLowerCase().includes(searchTerm)).slice(0, 10);
                if (filteredIcons.length > 0) {
                    filteredIcons.forEach(icon => {
                        const suggestionItem = document.createElement('div');
                        suggestionItem.className = 'icon-suggestion-item';
                        suggestionItem.innerHTML = `<i class="fa-solid ${icon.iconClass}"></i> <span>${icon.name} (${icon.iconClass})</span>`;
                        suggestionItem.addEventListener('click', () => {
                            productIconInput.value = icon.iconClass;
                            iconPreview.innerHTML = `<i class="fa-solid ${icon.iconClass}"></i>`;
                            selectedIconName = icon.iconClass;
                            iconSuggestionsDiv.style.display = 'none';
                        });
                        iconSuggestionsDiv.appendChild(suggestionItem);
                    });
                    iconSuggestionsDiv.style.display = 'block';
                } else {
                    iconSuggestionsDiv.style.display = 'none';
                }
            } else {
                iconSuggestionsDiv.style.display = 'none';
            }
            const currentIconClass = productIconInput.value.trim();
            iconPreview.innerHTML = currentIconClass ? `<i class="fa-solid ${currentIconClass}"></i>` : `<i class="fa-solid fa-question-circle"></i>`;
            selectedIconName = currentIconClass;
        });
        document.addEventListener('click', (e) => {
            if (!productIconInput.contains(e.target) && !iconSuggestionsDiv.contains(e.target)) {
                iconSuggestionsDiv.style.display = 'none';
            }
        });
    }

    addNewProductBtn.addEventListener('click', () => {
        clearForm();
        openProductModal();
    });

    closeProductModalBtn.addEventListener('click', closeProductModal);

    addCategoryQuickBtn.addEventListener('click', async () => {
        const { value: categoryName } = await Swal.fire({
            title: 'إضافة فئة جديدة', input: 'text', inputLabel: 'اسم الفئة',
            inputPlaceholder: 'أدخل اسم الفئة هنا', showCancelButton: true,
            confirmButtonText: 'إضافة', cancelButtonText: 'إلغاء',
            inputValidator: (value) => {
                if (!value) { return 'يجب إدخال اسم للفئة!' }
            }
        });
        if (categoryName) {
            try {
                const result = await window.api.addCategory(categoryName.trim());
                if (result.success) {
                    Swal.fire('تم!', 'تمت إضافة الفئة بنجاح.', 'success');
                    await loadCategoryDropdown(result.id); 
                } else { Swal.fire('خطأ!', result.message || 'فشل إضافة الفئة.', 'error'); }
            } catch (error) { Swal.fire('خطأ!', 'حدث خطأ غير متوقع.', 'error'); }
        }
    });

    window.addEventListener('click', (event) => {
        if (event.target == productModal) { closeProductModal(); }
    });

    function initializePage() {
        fetchAndRenderProducts();
        fetchAndRenderCategories();
        loadCategoryDropdown();
        updateFormForProductType('standard'); // Initial call
    }

    initializePage();
    
    addListener('products-update', fetchAndRenderProducts);
    addListener('categories-update', () => {
        fetchAndRenderCategories();
        loadCategoryDropdown();
    });
}