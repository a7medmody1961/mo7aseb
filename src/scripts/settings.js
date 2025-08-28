import { updateCustomDropdownValue } from './ui/custom-dropdown.js';

const currencySymbols = {
    "USD": "$", "EUR": "€", "GBP": "£", "JPY": "¥", "CHF": "CHF", "CAD": "C$",
    "AUD": "A$", "CNY": "¥", "INR": "₹", "BRL": "R$", "RUB": "₽", "MXN": "Mex$",
    "SGD": "S$", "HKD": "HK$", "KRW": "₩", "ZAR": "R", "TRY": "₺", "SEK": "kr",
    "NOK": "kr", "DKK": "kr", "PLN": "zł", "HUF": "Ft", "CZK": "Kč", "NZD": "NZ$",
    "PHP": "₱", "THB": "฿", "IDR": "Rp", "MYR": "RM", "VND": "₫", "EGP": "ج.م",
    "SAR": "ر.س", "AED": "د.إ", "KWD": "د.ك", "BHD": "د.ب", "OMR": "ر.ع",
    "QAR": "ر.ق", "JOD": "د.أ", "LBP": "ل.ل", "SYP": "ل.س", "IQD": "ع.د",
    "DZD": "د.ج", "MAD": "د.م", "TND": "د.ت",
};

export function init(appSettings, currentUser, addListener) {
    console.log("Settings script initialized.");

    const form = document.getElementById('settings-form');
    if (!form) return;

    // --- الربط بعناصر الواجهة الرسومية ---

    // الإعدادات العامة
    const generalInputs = ['storeName', 'storePhone', 'currency'];

    // نوع المتجر
    const storeTypeRadios = document.querySelectorAll('input[name="storeType"]');
    
    // (جديد) أنواع المنتجات
    const productTypeRadios = document.querySelectorAll('input[name="productType"]');

    // إعدادات الصالة
    const enableDineInTaxesToggle = document.getElementById('enableDineInTaxes');
    const dineInSettingsContent = document.getElementById('dineIn-settings-content');
    const dineInInputs = ['vatValueDineIn', 'vatTypeDineIn', 'serviceValueDineIn', 'serviceTypeDineIn'];

    // إعدادات الدليفري
    const enableDeliveryTaxesToggle = document.getElementById('enableDeliveryTaxes');
    const deliverySettingsContent = document.getElementById('delivery-settings-content');
    const deliveryInputs = ['deliveryFee', 'vatValueDelivery', 'vatTypeDelivery', 'serviceValueDelivery', 'serviceTypeDelivery'];

    // إعدادات واجهة البيع
    const enableCustomersToggle = document.getElementById('enableCustomers');
    const enableSalespersonsToggle = document.getElementById('enableSalespersons');
    const enableOrderNotesToggle = document.getElementById('enableOrderNotes');
    const enableInvoiceDiscountToggle = document.getElementById('enableInvoiceDiscount');
    const enableProductDiscountToggle = document.getElementById('enableProductDiscount');

    // إعدادات نقاط الولاء
    const enableLoyaltyPointsToggle = document.getElementById('enableLoyaltyPoints');
    const loyaltySettingsContent = document.getElementById('loyalty-settings-content');
    const loyaltyInputs = ['pointsEarnRate', 'pointsRedeemValue'];

    // --- وظائف التحكم في الواجهة ---

    function setupFeatureToggle(toggleElement, contentElement) {
        function updateVisibility() {
            contentElement.style.display = toggleElement.checked ? 'grid' : 'none';
        }
        toggleElement.addEventListener('change', updateVisibility);
        updateVisibility();
    }

    function updateStoreTypeVisibility() {
        const selectedType = document.querySelector('input[name="storeType"]:checked').value;
        const dineInContainer = document.querySelector('#dineIn-settings-content').closest('.feature-toggle-container');
        const deliveryContainer = document.querySelector('#delivery-settings-content').closest('.feature-toggle-container');

        dineInContainer.style.display = (selectedType === 'dine-in' || selectedType === 'both') ? 'block' : 'none';
        deliveryContainer.style.display = (selectedType === 'delivery' || selectedType === 'both') ? 'block' : 'none';
    }

    async function loadSettings() {
        try {
            const settings = await window.api.getSettings();

            const allInputs = [...generalInputs, ...dineInInputs, ...deliveryInputs, ...loyaltyInputs];
            allInputs.forEach(id => {
                const element = document.getElementById(id);
                if (element && settings.hasOwnProperty(id)) {
                    if (element.tagName === 'SELECT') {
                        updateCustomDropdownValue(id, settings[id]);
                    } else {
                        element.value = settings[id];
                    }
                }
            });

            const storeType = settings.storeType || 'dine-in';
            document.querySelector(`input[name="storeType"][value="${storeType}"]`).checked = true;
            
            // (جديد) تحميل إعداد نوع المنتج
            const productType = settings.productType || 'standard';
            document.querySelector(`input[name="productType"][value="${productType}"]`).checked = true;

            enableDineInTaxesToggle.checked = settings.enableDineInTaxes === 'true' || settings.enableDineInTaxes === true;
            enableDeliveryTaxesToggle.checked = settings.enableDeliveryTaxes === 'true' || settings.enableDeliveryTaxes === true;
            enableLoyaltyPointsToggle.checked = settings.enableLoyaltyPoints === 'true' || settings.enableLoyaltyPoints === true;

            enableCustomersToggle.checked = settings.enableCustomers === 'true' || settings.enableCustomers === true;
            enableSalespersonsToggle.checked = settings.enableSalespersons === 'true' || settings.enableSalespersons === true;
            enableOrderNotesToggle.checked = settings.enableOrderNotes === 'true' || settings.enableOrderNotes === true;
            enableInvoiceDiscountToggle.checked = settings.enableInvoiceDiscount === 'true' || settings.enableInvoiceDiscount === true;
            enableProductDiscountToggle.checked = settings.enableProductDiscount === 'true' || settings.enableProductDiscount === true;

            updateStoreTypeVisibility();
            setupFeatureToggle(enableDineInTaxesToggle, dineInSettingsContent);
            setupFeatureToggle(enableDeliveryTaxesToggle, deliverySettingsContent);
            setupFeatureToggle(enableLoyaltyPointsToggle, loyaltySettingsContent);

        } catch (error) {
            console.error('Failed to load settings:', error);
            Swال.fire('خطأ', 'فشل تحميل الإعدادات.', 'error');
        }
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const updatedSettings = {};

        const allInputIds = [...generalInputs, ...dineInInputs, ...deliveryInputs, ...loyaltyInputs];
        allInputIds.forEach(id => {
            const input = document.getElementById(id);
            if (input) updatedSettings[id] = input.value;
        });

        updatedSettings.storeType = document.querySelector('input[name="storeType"]:checked').value;
        
        // (جديد) حفظ إعداد نوع المنتج
        updatedSettings.productType = document.querySelector('input[name="productType"]:checked').value;

        updatedSettings.enableDineInTaxes = enableDineInTaxesToggle.checked;
        updatedSettings.enableDeliveryTaxes = enableDeliveryTaxesToggle.checked;
        updatedSettings.enableLoyaltyPoints = enableLoyaltyPointsToggle.checked;
        
        updatedSettings.enableCustomers = enableCustomersToggle.checked;
        updatedSettings.enableSalespersons = enableSalespersonsToggle.checked;
        updatedSettings.enableOrderNotes = enableOrderNotesToggle.checked;
        updatedSettings.enableInvoiceDiscount = enableInvoiceDiscountToggle.checked;
        updatedSettings.enableProductDiscount = enableProductDiscountToggle.checked;

        try {
            await window.api.updateSettings(updatedSettings);

            Swal.fire({
                icon: 'success',
                title: 'تم الحفظ',
                text: 'تم تحديث الإعدادات بنجاح. قد تتطلب بعض التغييرات إعادة تشغيل البرنامج.',
                timer: 3000,
                showConfirmButton: false
            });

        } catch (error) {
            console.error('Failed to save settings:', error);
            Swal.fire('خطأ', 'فشل حفظ الإعدادات.', 'error');
        }
    });

    storeTypeRadios.forEach(radio => radio.addEventListener('change', updateStoreTypeVisibility));
    
    loadSettings();
}

export { currencySymbols };