/**
 * Initializes all custom select dropdowns on the page.
 * Looks for elements with the class 'custom-select-wrapper'
 * and builds the custom UI around the native <select> element.
 */
export function initializeCustomDropdowns() {
  const customSelects = document.querySelectorAll('.custom-select-wrapper');

  customSelects.forEach((wrapper) => {
    const nativeSelect = wrapper.querySelector('select');
    if (!nativeSelect) return;

    // Prevent re-initialization
    if (wrapper.querySelector('.select-selected')) {
      return;
    }

    // 1. Create the selected item display element
    const selectedDisplay = document.createElement('div');
    selectedDisplay.classList.add('select-selected');

    // --- START: MODIFICATION ---
    // Check if there are any options before trying to access them
    if (nativeSelect.options.length > 0 && nativeSelect.selectedIndex !== -1) {
        selectedDisplay.innerHTML = nativeSelect.options[nativeSelect.selectedIndex].innerHTML;
    } else {
        selectedDisplay.innerHTML = '-- اختر --'; // Default text for empty select
    }
    // --- END: MODIFICATION ---

    wrapper.appendChild(selectedDisplay);

    // 2. Create the options container
    const optionsContainer = document.createElement('div');
    optionsContainer.classList.add('select-items');
    
    // 3. Create and append each option
    Array.from(nativeSelect.options).forEach((option, index) => {
      const optionDiv = document.createElement('div');
      optionDiv.innerHTML = option.innerHTML;
      optionDiv.dataset.value = option.value;

      if (index === nativeSelect.selectedIndex) {
        optionDiv.classList.add('same-as-selected');
      }

      // Event listener for when an option is clicked
      optionDiv.addEventListener('click', function(e) {
        const value = this.dataset.value;
        
        nativeSelect.value = value;
        selectedDisplay.innerHTML = this.innerHTML;

        const previouslySelected = optionsContainer.querySelector('.same-as-selected');
        if (previouslySelected) {
          previouslySelected.classList.remove('same-as-selected');
        }
        this.classList.add('same-as-selected');
        
        nativeSelect.dispatchEvent(new Event('change', { 'bubbles': true }));

        closeAllSelects();
      });
      optionsContainer.appendChild(optionDiv);
    });

    wrapper.appendChild(optionsContainer);

    // Event listener to open/close the dropdown
    selectedDisplay.addEventListener('click', function(e) {
      e.stopPropagation();
      closeAllSelects(this);
      optionsContainer.style.display = optionsContainer.style.display === 'block' ? 'none' : 'block';
      this.classList.toggle('select-arrow-active');
    });
  });

  /**
   * Closes all active custom dropdowns, except for the one passed as an argument.
   * @param {HTMLElement} [elmnt] - The element that should not be closed.
   */
  function closeAllSelects(elmnt) {
    const selectItems = document.querySelectorAll('.select-items');
    const selectedDisplays = document.querySelectorAll('.select-selected');

    selectItems.forEach((item, index) => {
      if (elmnt !== selectedDisplays[index]) {
        item.style.display = 'none';
        selectedDisplays[index].classList.remove('select-arrow-active');
      }
    });
  }

  document.addEventListener('click', closeAllSelects);
}

/**
 * Function to update the displayed value of a custom dropdown programmatically
 * @param {string} selectId - The ID of the native select element.
 * @param {string} newValue - The new value to set.
 */
export function updateCustomDropdownValue(selectId, newValue) {
    const nativeSelect = document.getElementById(selectId);
    if (!nativeSelect) return;

    const wrapper = nativeSelect.closest('.custom-select-wrapper');
    if (!wrapper) return;

    nativeSelect.value = newValue;

    const selectedDisplay = wrapper.querySelector('.select-selected');
    const optionsContainer = wrapper.querySelector('.select-items');

    const newSelectedOption = nativeSelect.options[nativeSelect.selectedIndex];
    
    if (newSelectedOption && selectedDisplay) {
        selectedDisplay.innerHTML = newSelectedOption.innerHTML;
    } else if (selectedDisplay) {
        // Handle case where the value is cleared (e.g., '') and no option matches
        const firstOption = nativeSelect.options[0];
        selectedDisplay.innerHTML = firstOption ? firstOption.innerHTML : '-- اختر --';
    }

    if (optionsContainer) {
        const previouslySelected = optionsContainer.querySelector('.same-as-selected');
        if (previouslySelected) {
            previouslySelected.classList.remove('same-as-selected');
        }
        const newSelectedDiv = optionsContainer.querySelector(`div[data-value="${newValue}"]`);
        if (newSelectedDiv) {
            newSelectedDiv.classList.add('same-as-selected');
        }
    }
}
