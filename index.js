document.addEventListener('DOMContentLoaded', (event) => {
    // Ang lahat ng code, kasama ang variable declarations at listeners, ay safe na dito.

    let selectedImages = [];

    // ===================================================================================
    // 1. CACHE DOM ELEMENTS
    // ===================================================================================
    // FONT-SIZE ADJUST HELPER
    // ===================================================================================
    function adjustFontSizeToFit(element, container) {
        if (!element || !container) return;

        let style = window.getComputedStyle(element);
        let currentFontSize = parseFloat(style.fontSize);
        let currentLetterSpacing = parseFloat(style.letterSpacing);
        if (isNaN(currentLetterSpacing)) currentLetterSpacing = 0; // Handle 'normal'

        // 1. Try reducing letter-spacing first (down to -1px) to keep font size large
        while (element.scrollWidth > container.offsetWidth && currentLetterSpacing > -1) {
            currentLetterSpacing -= 0.1;
            element.style.letterSpacing = `${currentLetterSpacing}px`;
        }

        // 2. If still doesn't fit, reduce font size
        while (element.scrollWidth > container.offsetWidth && currentFontSize > 8) {
            currentFontSize -= 0.5; // Decrease font size by a small amount
            element.style.fontSize = `${currentFontSize}px`;
        }
    }

    // ===================================================================================
    const reportForm = document.getElementById("report-form");

    const imageInput = document.getElementById("imageInput");
    const previewDiv = document.getElementById("preview");
    const printDiv = document.getElementById("printDiv");
    const loadingSpinner = document.getElementById("loadingSpinner");
    // Print Options Modal elements
    const printOptionsModal = document.getElementById('printOptionsModal');
    const paperSizeSelect = document.getElementById('paperSizeSelect');
    const generatePdfBtn = document.getElementById('generatePdfBtn');
    const cancelPrintBtn = document.getElementById('cancelPrintBtn');
    const pdfPreviewModal = document.getElementById('pdfPreviewModal');
    const pdfPreviewFrame = document.getElementById('pdfPreviewFrame');
    const savePdfFromPreviewBtn = document.getElementById('savePdfFromPreviewBtn');
    const closePdfPreviewBtn = document.getElementById('closePdfPreviewBtn');
    let generatedPdfForSave = null; // To hold the generated PDF object
    const nativePrintPreviewModal = document.getElementById('nativePrintPreviewModal');
    const nativePrintPreviewContent = document.getElementById('nativePrintPreviewContent');
    const confirmPrintBtn = document.getElementById('confirmPrintBtn');
    const closeNativePrintPreviewBtn = document.getElementById('closeNativePrintPreviewBtn');

    // Determine report type for local storage and dynamic printing
    let currentReportType = '';
    if (document.title.includes('Nasal')) {
        currentReportType = 'nasal';
    } else if (document.title.includes('Laryngeal')) {
        currentReportType = 'laryngeal';
    } else if (document.title.includes('ENT Endoscopy System')) {
        currentReportType = 'index';
    } else if (document.title.includes('Settings')) {
        currentReportType = 'settings';
    }
    const localStorageKey = currentReportType ? `${currentReportType}EndoscopyData` : 'endoscopyData'; // Fallback
    // Optional: Only cache patientNameInput if needed globally
    const patientNameInput = document.getElementById("patientName");

    // Check if the form was successfully loaded. If not, stop execution.
    if (!reportForm) {
        // If it's not a report page, this is fine. We'll check for other logic.
        console.log("Not a report page. Looking for settings form...");
    }

    // ===================================================================================
    // CUSTOM MODAL LOGIC (Replaces Alert/Confirm)
    // ===================================================================================
    const messageModal = document.getElementById('messageModal');
    const msgModalTitle = document.getElementById('msgModalTitle');
    const msgModalText = document.getElementById('msgModalText');
    const msgModalOkBtn = document.getElementById('msgModalOkBtn');
    const msgModalCancelBtn = document.getElementById('msgModalCancelBtn');

    function showCustomAlert(message, title = 'Notification') {
        if (!messageModal) { alert(message); return; } // Fallback
        msgModalTitle.textContent = title;
        msgModalText.textContent = message;
        msgModalCancelBtn.style.display = 'none';
        msgModalOkBtn.textContent = 'OK';
        
        // Use onclick to overwrite previous handlers (fixes stale reference issue)
        msgModalOkBtn.onclick = () => {
            messageModal.style.display = 'none';
        };
        
        messageModal.style.display = 'flex';
    }

    function showCustomConfirm(message, callback, title = 'Confirmation') {
        if (!messageModal) { const result = confirm(message); callback(result); return; } // Fallback
        msgModalTitle.textContent = title;
        msgModalText.textContent = message;
        msgModalCancelBtn.style.display = 'inline-block';
        msgModalOkBtn.textContent = 'Yes';

        // Use onclick to overwrite previous handlers
        msgModalOkBtn.onclick = () => {
            messageModal.style.display = 'none';
            callback(true);
        };

        msgModalCancelBtn.onclick = () => {
            messageModal.style.display = 'none';
            callback(false);
        };
        
        messageModal.style.display = 'flex';
    }

    // ===================================================================================
    // HELPER: GET PHYSICIANS LIST
    // ===================================================================================
    function getPhysicians() {
        const stored = localStorage.getItem('clinicPhysicians');
        if (stored) return JSON.parse(stored);
        // Default physicians if none stored
        return [
            'Jess Ressurecion M. Jardin, MD, FPSO-HNS',
            'Monique C. Jardin, MD, DPO-HNS'
        ];
    }

    // ===================================================================================
    // EVENT LISTENERS
    // ===================================================================================
    // Attach listeners only if the elements exist on the current page.
    // This makes the script more robust and prevents errors on other pages.
    
    // Listeners for report pages (Nasal/Laryngeal)
    if (currentReportType === 'nasal' || currentReportType === 'laryngeal') {
        document.getElementById('imageInput')?.addEventListener('change', handleImageUpload);
        
        // Initialize Video to Image feature
        setupVideoToImage();

        // Button listeners
        document.getElementById('savePdfBtn')?.addEventListener('click', () => printReport({ showPreview: true }));
        document.getElementById('printBtn')?.addEventListener('click', handleNativePrint);
        document.getElementById('clearFormBtn')?.addEventListener('click', () => clearForm(true));
        document.getElementById('saveRecordBtn')?.addEventListener('click', () => saveRecordToLocalDB(false));
        document.getElementById('loadDbBtn')?.addEventListener('click', showSavedRecordsModal);

        // Help Modal Logic
        const helpBtn = document.getElementById('helpBtn');
        const helpModal = document.getElementById('helpModal');
        const closeHelpBtn = document.getElementById('closeHelpBtn');

        if (helpBtn && helpModal && closeHelpBtn) {
            helpBtn.addEventListener('click', () => {
                helpModal.style.display = 'flex';
            });
            closeHelpBtn.addEventListener('click', () => {
                helpModal.style.display = 'none';
            });
            // Close on click outside
            helpModal.addEventListener('click', (e) => {
                if (e.target === helpModal) helpModal.style.display = 'none';
            });
        }

        // ===================================================================================
        // TUTORIAL MODE LOGIC
        // ===================================================================================
        const tutorialBtn = document.getElementById('tutorialBtn');
        
        if (tutorialBtn) {
            const steps = [
                { id: 'printBtn', title: '🖨️ Print Report', text: 'Opens the print dialog immediately. Use this if you want to print directly to a printer.' },
                { id: 'savePdfBtn', title: '📄 Save as PDF', text: 'Generates a high-quality PDF file of the report which you can save, email, or print later.' },
                { id: 'saveRecordBtn', title: '💾 Save Record', text: 'Saves the patient data securely in this browser\'s local database. Useful for keeping records on this specific device.' },
                { id: 'loadDbBtn', title: '📂 Load Saved', text: 'Opens a list of all records you saved previously. You can search, view, edit, or delete old reports here.' },
                { id: 'clearFormBtn', title: '❌ Clear Form', text: 'Resets all fields and removes all images to start a fresh report.' },
                { id: 'helpBtn', title: '❓ Help', text: 'Shows a quick reference guide explaining these buttons anytime you need it.' }
            ];

            let currentStepIndex = 0;
            let overlay, tooltip;

            function createTutorialElements() {
                overlay = document.createElement('div');
                overlay.className = 'tutorial-overlay';
                document.body.appendChild(overlay);

                tooltip = document.createElement('div');
                tooltip.className = 'tutorial-tooltip';
                document.body.appendChild(tooltip);
            }

            function showStep(index) {
                if (index >= steps.length) {
                    endTutorial();
                    return;
                }

                const step = steps[index];
                const element = document.getElementById(step.id);

                if (!element) {
                    showStep(index + 1); // Skip if element not found
                    return;
                }

                // Highlight element
                document.querySelectorAll('.tutorial-active-element').forEach(el => {
                    el.classList.remove('tutorial-active-element');
                });
                element.classList.add('tutorial-active-element');

                // Position tooltip
                const rect = element.getBoundingClientRect();
                const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
                
                // Position below the element, centered
                let top = rect.bottom + scrollTop + 15;
                let left = rect.left + (rect.width / 2) - 140; // Center 280px tooltip

                // Boundary checks to keep tooltip on screen
                if (left < 10) left = 10;
                if (left + 280 > window.innerWidth) left = window.innerWidth - 290;

                tooltip.style.top = `${top}px`;
                tooltip.style.left = `${left}px`;
                
                // Content
                tooltip.innerHTML = `
                    <h4>${step.title}</h4>
                    <p>${step.text}</p>
                    <div class="tutorial-controls">
                        <button class="tutorial-btn tutorial-skip" id="tutSkipBtn">Skip</button>
                        <button class="tutorial-btn tutorial-next" id="tutNextBtn">${index === steps.length - 1 ? 'Finish' : 'Next'}</button>
                    </div>
                `;
                
                overlay.style.display = 'block';
                tooltip.style.display = 'block';

                // Listeners
                document.getElementById('tutNextBtn').onclick = () => {
                    currentStepIndex++;
                    showStep(currentStepIndex);
                };
                document.getElementById('tutSkipBtn').onclick = endTutorial;
                
                // Scroll to element
                element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }

            function endTutorial() {
                overlay.style.display = 'none';
                tooltip.style.display = 'none';
                document.querySelectorAll('.tutorial-active-element').forEach(el => {
                    el.classList.remove('tutorial-active-element');
                });
                currentStepIndex = 0;
            }

            tutorialBtn.addEventListener('click', () => {
                if (!overlay) createTutorialElements();
                currentStepIndex = 0;
                showStep(0);
            });
        }

        // Populate Physician Select
        const physicianSelect = document.getElementById('physician');
        if (physicianSelect) {
            const physicians = getPhysicians();
            physicianSelect.innerHTML = ''; // Clear existing options
            physicians.forEach((name, index) => {
                const option = document.createElement('option');
                option.value = name;
                option.textContent = name;
                if (index === 0) option.selected = true; // Select first by default
                physicianSelect.appendChild(option);
            });
        }

        // Listeners for the new Print Options Modal
        generatePdfBtn?.addEventListener('click', () => {
            const selectedSize = paperSizeSelect.value;
            printOptionsModal.style.display = 'none';
            // Call generatePdf and tell it to show the preview
            printReport({ paperFormat: selectedSize, showPreview: true });
        });
        cancelPrintBtn?.addEventListener('click', () => printOptionsModal.style.display = 'none');

        // Listeners for the new PDF Preview Modal
        savePdfFromPreviewBtn?.addEventListener('click', () => {
            if (generatedPdfForSave) {
                generatedPdfForSave.pdf.save(generatedPdfForSave.pdfFilename);
            }
            pdfPreviewModal.style.display = 'none';
        });
        closePdfPreviewBtn?.addEventListener('click', () => {
            pdfPreviewModal.style.display = 'none';
            // Revoke the blob URL to free up memory
            if (pdfPreviewFrame.src.startsWith('blob:')) {
                URL.revokeObjectURL(pdfPreviewFrame.src);
            }
        });

        // Listeners for the new Native Print Preview Modal
        confirmPrintBtn?.addEventListener('click', () => window.print());
        closeNativePrintPreviewBtn?.addEventListener('click', () => nativePrintPreviewModal.style.display = 'none');

        // ===================================================================================
        // SIGNATURE PAD LOGIC (MOVED HERE)
        // ===================================================================================
        // Cache signature elements ONLY when on the correct page
        const signatureModal = document.getElementById('signatureModal');
        const signaturePadCanvas = document.getElementById('signature-pad');
        const saveSignatureBtn = document.getElementById('saveSignatureBtn');
        const clearSignatureBtn = document.getElementById('clearSignatureBtn');
        const cancelSignatureBtn = document.getElementById('cancelSignatureBtn');
        const signaturePreviewContainer = document.getElementById('signature-preview-container');
        const signaturePreview = document.getElementById('signature-preview');
        const signaturePlaceholder = document.getElementById('signature-placeholder');
        const doctorSignatureInput = document.getElementById('doctorSignature');
        let signaturePad;

        // Now, check if the canvas exists before initializing
        if (signaturePadCanvas) {
            signaturePad = new SignaturePad(signaturePadCanvas);

            // Open modal
            signaturePreviewContainer.addEventListener('click', () => {
                signatureModal.style.display = 'flex';
                // Adjust canvas size on open to ensure it's correctly sized
                const ratio = Math.max(window.devicePixelRatio || 1, 1);
                signaturePadCanvas.width = signaturePadCanvas.offsetWidth * ratio;
                signaturePadCanvas.height = signaturePadCanvas.offsetHeight * ratio;
                signaturePadCanvas.getContext("2d").scale(ratio, ratio);
                signaturePad.clear(); // Clear any previous content
            });

            // Save signature
            saveSignatureBtn.addEventListener('click', () => {
                if (signaturePad.isEmpty()) {
                    showCustomAlert("Please provide a signature first.", "Warning");
                } else {
                    const dataURL = signaturePad.toDataURL('image/png');
                    signaturePreview.src = dataURL;
                    signaturePreview.style.display = 'block';
                    signaturePlaceholder.style.display = 'none';
                    doctorSignatureInput.value = dataURL; // Store in hidden input
                    signatureModal.style.display = 'none';
                    saveToLocal(); // Auto-save after signing
                }
            });

            // Clear signature
            clearSignatureBtn.addEventListener('click', () => {
                signaturePad.clear();
            });

            // Cancel
            cancelSignatureBtn.addEventListener('click', () => {
                signatureModal.style.display = 'none';
            });
        }

        function clearSavedSignature() {
            signaturePreview.src = '';
            signaturePreview.style.display = 'none';
            signaturePlaceholder.style.display = 'block';
            doctorSignatureInput.value = '';
            saveToLocal();
        }

        function loadDataIntoForm(data, confirmOverwrite = false, onSuccess = null) {
            const proceed = () => {
                clearFormWithoutConfirmation();
                for (const key in data) {
                    if (key === 'images') {
                    // Validate that images is an array and contains strings to prevent PDF errors
                    if (Array.isArray(data.images)) {
                        selectedImages = data.images.filter(img => typeof img === 'string' && img.length > 0);
                    } else {
                        selectedImages = [];
                    }
                    refreshPreview();
                } else if (key === 'procedureDate') {
                    const element = document.getElementById(key);
                    if (element) {
                        element.value = data[key] ? data[key] : getTodayDate();
                    }
                } else {
                    const element = document.getElementById(key);
                    if (element) element.value = data[key] || '';
                }
            }
            // Restore signature
            if (data.doctorSignature && typeof data.doctorSignature === 'string') {
                doctorSignatureInput.value = data.doctorSignature;
                signaturePreview.src = data.doctorSignature;
                signaturePreview.style.display = 'block';
                signaturePlaceholder.style.display = 'none';
            }
                if (onSuccess) onSuccess();
            };

            if (confirmOverwrite) {
                showCustomConfirm("Loading a saved record will clear the current form data. Are you sure you want to proceed?", (confirmed) => {
                    if (confirmed) proceed();
                }, "Load Record");
            } else {
                proceed();
            }
        }

        // ===================================================================================
        // 7. AUTO-SAVE & AUTO-LOAD LOGIC (MOVED HERE)
        // ===================================================================================
        function saveToLocal() {
            const data = getFormData();
            localStorage.setItem(localStorageKey, JSON.stringify(data));
        }

        // Add auto-save listeners to all form elements
        Array.from(reportForm.elements).forEach(element => {
            if (element.type !== 'file' && element.tagName !== 'BUTTON') {
                element.addEventListener('input', saveToLocal);
            }
        });

        // Auto-load from localStorage
        const saved = localStorage.getItem(localStorageKey);
        if (saved) {
            const data = JSON.parse(saved);
            loadDataIntoForm(data);
        }
    }

    // ===================================================================================
    // THEME (DARK MODE) SWITCHER
    // ===================================================================================
    const themeToggle = document.getElementById('theme-toggle');
    const currentTheme = localStorage.getItem('theme');

    if (currentTheme === 'dark') {
        document.body.classList.add('dark-mode');
        if (themeToggle) themeToggle.checked = true;
    }

    if (themeToggle) {
        themeToggle.addEventListener('change', function() {
            if (this.checked) {
                document.body.classList.add('dark-mode');
                localStorage.setItem('theme', 'dark');
            } else {
                document.body.classList.remove('dark-mode');
                localStorage.setItem('theme', 'light');
            }
        });
    }

    // ===================================================================================
    // SETTINGS PAGE LOGIC
    // ===================================================================================
    if (currentReportType === 'settings') {
        const settingsForm = document.getElementById('settings-form');
        const saveBtn = document.getElementById('saveSettingsBtn');
        const settingsStorageKey = 'clinicSettings';

        // Listener for Hospital Header Select to toggle custom input
        const headerSelect = document.getElementById('hospitalHeaderSelect');
        const customHeaderContainer = document.getElementById('customHeaderContainer');
        if (headerSelect && customHeaderContainer) {
            headerSelect.addEventListener('change', function() {
                customHeaderContainer.style.display = (this.value === 'custom') ? 'block' : 'none';
            });
        }

        // Preview Header Logic
        const previewBtn = document.getElementById('previewHeaderBtn');
        const previewContainer = document.getElementById('headerPreviewContainer');
        
        // Helper to read file
        function readFileAsBase64(file) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = reject;
                reader.readAsDataURL(file);
            });
        }

        if (previewBtn && previewContainer) {
            const updatePreview = async () => {
                // Get saved settings for fallback
                const savedSettings = JSON.parse(localStorage.getItem(settingsStorageKey) || '{}');
                
                // Handle Logos - Check inputs first (for live preview), then saved, then default
                const leftInput = document.getElementById('leftLogoInput');
                let leftLogoSrc = savedSettings.leftLogo || 'image/rmci-logo.png';
                if (leftInput && leftInput.files && leftInput.files[0]) {
                    try { leftLogoSrc = await readFileAsBase64(leftInput.files[0]); } catch(e) { console.error(e); }
                }

                const rightInput = document.getElementById('rightLogoInput');
                let rightLogoSrc = savedSettings.rightLogo || 'image/ent-logo.webp';
                if (rightInput && rightInput.files && rightInput.files[0]) {
                    try { rightLogoSrc = await readFileAsBase64(rightInput.files[0]); } catch(e) { console.error(e); }
                }

                // Get current form values
                const hospitalHeader = settingsForm.elements.hospitalHeader.value;
                const customHeaderText = settingsForm.elements.customHeaderText.value;
                const clinicName = settingsForm.elements.clinicName.value || 'JARDIN MENTOR CLINIC';
                const address = settingsForm.elements.clinicAddress.value || 'Zone 4 Capunuyan Aplaya, Jasaan Misamis Oriental';
                const rehabTextRaw = settingsForm.elements.rehabCenterText.value || 'MINDANAO EAR, NOSE, THROAT OUT-PATIENT REHABILITATION CENTER\n(MENTOR)';
                const rehabText = rehabTextRaw.replace(/\n/g, '<br>');

                // Get Styling Settings
                const headerFont = settingsForm.elements.headerFontFamily.value;
                const logoSize = settingsForm.elements.logoSize.value;
                const hospSize = settingsForm.elements.hospitalNameFontSize.value;
                const hospBold = settingsForm.elements.hospitalNameBold.checked ? 'bold' : 'normal';
                const subSize = settingsForm.elements.subtitleFontSize.value;
                const subBold = settingsForm.elements.subtitleBold.checked ? 'bold' : 'normal';
                const clinicSize = settingsForm.elements.clinicNameFontSize.value;
                const clinicBold = settingsForm.elements.clinicNameBold.checked ? 'bold' : 'normal';
                const addrSize = settingsForm.elements.addressFontSize.value;
                const addrBold = settingsForm.elements.addressBold.checked ? 'bold' : 'normal';

                // Get template
                const template = document.getElementById('printHeaderTemplate');
                if (!template) return;

                // Clone and populate
                const clone = document.createElement('div');
                clone.innerHTML = template.innerHTML;

                // Update Logos in Preview
                const imgs = clone.querySelectorAll('img');
                imgs.forEach(img => {
                    if (img.alt === 'Left Logo') img.src = leftLogoSrc;
                    if (img.alt === 'Right Logo') img.src = rightLogoSrc;
                    // Ensure they are visible
                    img.style.width = `${logoSize}px`;
                    img.style.height = `${logoSize}px`;
                    img.style.display = 'block';
                });

                // Update Hospital Header Text
                const textBlock = clone.querySelector('.header-text-block');
                if (textBlock) textBlock.style.fontFamily = headerFont;

                if (textBlock) {
                    if (hospitalHeader === 'custom') {
                        const formattedCustom = (customHeaderText || '').replace(/\n/g, '<br>');
                        textBlock.innerHTML = `<div style="font-weight: bold; font-size: 14px; margin-bottom: 5px; line-height: 1.2; text-align: center;">${formattedCustom}</div>`;
                    } else {
                        let hospitalNameLine = 'REVER MEDICAL CENTER INC.';
                        if (hospitalHeader === 'capitol') {
                            hospitalNameLine = 'CAPITOL UNIVERSITY MEDICAL CENTER';
                        }
                        textBlock.innerHTML = `
                            <div style="margin-bottom: 5px; line-height: 1.2; text-align: center;">
                                <span class="hospital-name-span" style="font-weight: ${hospBold}; font-size: ${hospSize}px; white-space: nowrap;">${hospitalNameLine}</span><br>
                                <span class="subtitle-span" style="font-weight: ${subBold}; font-size: ${subSize}px; display: block; margin-bottom: 2px; white-space: nowrap;">
                                    ${rehabText}
                                </span><br>
                                <span style="font-weight: ${clinicBold}; font-size: ${clinicSize}px;">${clinicName}</span><br>
                                <span style="font-weight: ${addrBold}; font-size: ${addrSize}px;">${address}</span>
                            </div>`;
                    }
                }

                previewContainer.innerHTML = '';
                previewContainer.appendChild(clone);
                previewContainer.style.display = 'block'; // Make it visible so it has dimensions

                // Adjust font size after rendering
                const hospitalNameSpan = previewContainer.querySelector('.hospital-name-span');
                const subtitleSpan = previewContainer.querySelector('.subtitle-span');
                const textBlockContainer = previewContainer.querySelector('.header-text-block');
                adjustFontSizeToFit(hospitalNameSpan, textBlockContainer);
                adjustFontSizeToFit(subtitleSpan, textBlockContainer);
            };

            // Button click triggers toggle (Show/Hide)
            previewBtn.addEventListener('click', () => {
                if (previewContainer.style.display === 'none' || previewContainer.style.display === '') {
                    updatePreview();
                    previewBtn.textContent = "Hide Header Preview";
                    previewBtn.style.backgroundColor = "var(--secondary-hover-color)"; // Darker color to indicate active
                } else {
                    previewContainer.style.display = 'none';
                    previewBtn.textContent = "Show Header Preview";
                    previewBtn.style.backgroundColor = "var(--secondary-color)"; // Reset color
                }
            });

            // Auto-update on input change if preview is visible
            const inputs = settingsForm.querySelectorAll('input, select, textarea');
            inputs.forEach(input => {
                const eventType = (input.type === 'file' || input.tagName === 'SELECT') ? 'change' : 'input';
                input.addEventListener(eventType, () => {
                    if (previewContainer.style.display !== 'none') {
                        updatePreview();
                    }
                });
            });

            // Reset Styling Button Logic
            const resetStylingBtn = document.getElementById('resetStylingBtn');
            const undoStylingBtn = document.getElementById('undoStylingBtn');
            let previousStylingState = {};

            if (resetStylingBtn) {
                resetStylingBtn.addEventListener('click', () => {
                    showCustomConfirm("Are you sure you want to reset all header styling to default values?", (confirmed) => {
                        if (confirmed) {
                            // Save current state before resetting
                            previousStylingState = {
                                headerFontFamily: settingsForm.elements.headerFontFamily.value,
                                logoSize: settingsForm.elements.logoSize.value,
                                hospitalNameFontSize: settingsForm.elements.hospitalNameFontSize.value,
                                hospitalNameBold: settingsForm.elements.hospitalNameBold.checked,
                                subtitleFontSize: settingsForm.elements.subtitleFontSize.value,
                                subtitleBold: settingsForm.elements.subtitleBold.checked,
                                clinicNameFontSize: settingsForm.elements.clinicNameFontSize.value,
                                clinicNameBold: settingsForm.elements.clinicNameBold.checked,
                                addressFontSize: settingsForm.elements.addressFontSize.value,
                                addressBold: settingsForm.elements.addressBold.checked
                            };

                            settingsForm.elements.headerFontFamily.value = 'Arial, sans-serif';
                            settingsForm.elements.logoSize.value = '120';
                            settingsForm.elements.hospitalNameFontSize.value = '26';
                            settingsForm.elements.hospitalNameBold.checked = true;
                            settingsForm.elements.subtitleFontSize.value = '14';
                            settingsForm.elements.subtitleBold.checked = false;
                            settingsForm.elements.clinicNameFontSize.value = '20';
                            settingsForm.elements.clinicNameBold.checked = true;
                            settingsForm.elements.addressFontSize.value = '12';
                            settingsForm.elements.addressBold.checked = false;

                            if (previewContainer.style.display !== 'none') {
                                updatePreview();
                            }
                            
                            // Show Undo button
                            if (undoStylingBtn) undoStylingBtn.style.display = 'inline-block';
                            showCustomAlert('Header styling has been reset to default values. Please save settings to apply changes permanently.', 'Styling Reset');
                        }
                    }, "Reset Confirmation");
                });
            }

            if (undoStylingBtn) {
                undoStylingBtn.addEventListener('click', () => {
                    // Restore previous state
                    settingsForm.elements.headerFontFamily.value = previousStylingState.headerFontFamily;
                    settingsForm.elements.logoSize.value = previousStylingState.logoSize;
                    settingsForm.elements.hospitalNameFontSize.value = previousStylingState.hospitalNameFontSize;
                    settingsForm.elements.hospitalNameBold.checked = previousStylingState.hospitalNameBold;
                    settingsForm.elements.subtitleFontSize.value = previousStylingState.subtitleFontSize;
                    settingsForm.elements.subtitleBold.checked = previousStylingState.subtitleBold;
                    settingsForm.elements.clinicNameFontSize.value = previousStylingState.clinicNameFontSize;
                    settingsForm.elements.clinicNameBold.checked = previousStylingState.clinicNameBold;
                    settingsForm.elements.addressFontSize.value = previousStylingState.addressFontSize;
                    settingsForm.elements.addressBold.checked = previousStylingState.addressBold;

                    if (previewContainer.style.display !== 'none') updatePreview();
                    undoStylingBtn.style.display = 'none';
                    showCustomAlert('Styling settings restored.', 'Undo Successful');
                });
            }

            // Physician Management Logic
            const physicianList = document.getElementById('physicianList');
            const newPhysicianInput = document.getElementById('newPhysicianName');
            const addPhysicianBtn = document.getElementById('addPhysicianBtn');

            function renderPhysicians() {
                if (!physicianList) return;
                const physicians = getPhysicians();
                physicianList.innerHTML = '';
                physicians.forEach((name, index) => {
                    const li = document.createElement('li');
                    Object.assign(li.style, {
                        padding: '10px', borderBottom: '1px solid var(--border-color)',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                    });
                    
                    const span = document.createElement('span');
                    span.textContent = name;
                    
                    const removeBtn = document.createElement('button');
                    removeBtn.type = 'button';
                    removeBtn.textContent = 'Remove';
                    Object.assign(removeBtn.style, {
                        backgroundColor: '#e74c3c', padding: '5px 10px', fontSize: '12px',
                        margin: '0', color: 'white', border: 'none', borderRadius: '3px', cursor: 'pointer'
                    });
                    
                    removeBtn.onclick = () => {
                        showCustomConfirm(`Are you sure you want to remove ${name}?`, (confirmed) => {
                            if (confirmed) {
                                physicians.splice(index, 1);
                                localStorage.setItem('clinicPhysicians', JSON.stringify(physicians));
                                renderPhysicians();
                            }
                        }, "Remove Physician");
                    };
                    
                    li.appendChild(span);
                    li.appendChild(removeBtn);
                    physicianList.appendChild(li);
                });
            }

            if (addPhysicianBtn) {
                addPhysicianBtn.addEventListener('click', () => {
                    const name = newPhysicianInput.value.trim();
                    if (name) {
                        const physicians = getPhysicians();
                        physicians.push(name);
                        localStorage.setItem('clinicPhysicians', JSON.stringify(physicians));
                        newPhysicianInput.value = '';
                        renderPhysicians();
                    }
                });
            }

            renderPhysicians();
        }

        // Function to save settings
        async function saveSettings(e) {
            if (e) e.preventDefault(); // Prevent default form submission

            const saveBtn = document.getElementById('saveSettingsBtn');
            const originalText = saveBtn ? saveBtn.textContent : 'Save Settings';
            if (saveBtn) {
                saveBtn.textContent = 'Saving...';
                saveBtn.disabled = true;
            }
            
            // Add a short delay to ensure the "Saving..." state is visible and feels responsive
            await new Promise(resolve => setTimeout(resolve, 500));

            try {
                const settings = JSON.parse(localStorage.getItem(settingsStorageKey) || '{}');
                
                // Safely get values
                if (settingsForm.elements.clinicName) settings.clinicName = settingsForm.elements.clinicName.value;
                if (settingsForm.elements.clinicAddress) settings.clinicAddress = settingsForm.elements.clinicAddress.value;
                if (settingsForm.elements.rehabCenterText) settings.rehabCenterText = settingsForm.elements.rehabCenterText.value;
                if (settingsForm.elements.hospitalHeader) settings.hospitalHeader = settingsForm.elements.hospitalHeader.value;
                if (settingsForm.elements.customHeaderText) settings.customHeaderText = settingsForm.elements.customHeaderText.value;

                // Save Styling Settings
                settings.headerFontFamily = settingsForm.elements.headerFontFamily.value;
                settings.logoSize = settingsForm.elements.logoSize.value;
                settings.hospitalNameFontSize = settingsForm.elements.hospitalNameFontSize.value;
                settings.hospitalNameBold = settingsForm.elements.hospitalNameBold.checked;
                settings.subtitleFontSize = settingsForm.elements.subtitleFontSize.value;
                settings.subtitleBold = settingsForm.elements.subtitleBold.checked;
                settings.clinicNameFontSize = settingsForm.elements.clinicNameFontSize.value;
                settings.clinicNameBold = settingsForm.elements.clinicNameBold.checked;
                settings.addressFontSize = settingsForm.elements.addressFontSize.value;
                settings.addressBold = settingsForm.elements.addressBold.checked;

                // Handle Logos
                const leftInput = document.getElementById('leftLogoInput');
                if (leftInput && leftInput.files.length > 0) {
                    settings.leftLogo = await readFileAsBase64(leftInput.files[0]);
                }

                const rightInput = document.getElementById('rightLogoInput');
                if (rightInput && rightInput.files.length > 0) {
                    settings.rightLogo = await readFileAsBase64(rightInput.files[0]);
                }

                // Try to save to localStorage with error handling
                try {
                    localStorage.setItem(settingsStorageKey, JSON.stringify(settings));
                    showCustomAlert('Your clinic settings have been successfully saved.', 'Settings Saved');
                } catch (storageError) {
                    if (storageError.name === 'QuotaExceededError' || storageError.code === 22) {
                        showCustomAlert('Storage limit exceeded! The logo images might be too large. Please try smaller images.', 'Storage Error');
                    } else {
                        throw storageError;
                    }
                }
            } catch (error) {
                console.error("Error saving settings:", error);
                showCustomAlert('Failed to save settings: ' + error.message, 'Error');
            } finally {
                if (saveBtn) {
                    saveBtn.textContent = originalText;
                    saveBtn.disabled = false;
                }
            }
        }

        // Load existing settings into the form
        const savedSettings = JSON.parse(localStorage.getItem(settingsStorageKey) || '{}');
        settingsForm.elements.clinicName.value = savedSettings.clinicName || '';
        settingsForm.elements.clinicAddress.value = savedSettings.clinicAddress || '';
        settingsForm.elements.rehabCenterText.value = savedSettings.rehabCenterText !== undefined ? savedSettings.rehabCenterText : 'MINDANAO EAR, NOSE, THROAT OUT-PATIENT REHABILITATION CENTER\n(MENTOR)';
        
        if (settingsForm.elements.hospitalHeader) {
            settingsForm.elements.hospitalHeader.value = savedSettings.hospitalHeader || 'rever';
            // Trigger change event to update UI (show/hide custom input)
            settingsForm.elements.hospitalHeader.dispatchEvent(new Event('change'));
        }
        if (settingsForm.elements.customHeaderText) {
            settingsForm.elements.customHeaderText.value = savedSettings.customHeaderText || '';
        }

        // Load Styling Settings (with defaults)
        settingsForm.elements.headerFontFamily.value = savedSettings.headerFontFamily || 'Arial, sans-serif';
        settingsForm.elements.logoSize.value = savedSettings.logoSize || '120';
        settingsForm.elements.hospitalNameFontSize.value = savedSettings.hospitalNameFontSize || '26';
        settingsForm.elements.hospitalNameBold.checked = savedSettings.hospitalNameBold !== false; // Default true
        settingsForm.elements.subtitleFontSize.value = savedSettings.subtitleFontSize || '14';
        settingsForm.elements.subtitleBold.checked = savedSettings.subtitleBold === true; // Default false
        settingsForm.elements.clinicNameFontSize.value = savedSettings.clinicNameFontSize || '20';
        settingsForm.elements.clinicNameBold.checked = savedSettings.clinicNameBold !== false; // Default true
        settingsForm.elements.addressFontSize.value = savedSettings.addressFontSize || '12';
        settingsForm.elements.addressBold.checked = savedSettings.addressBold === true; // Default false

        // Reset Logo Listeners
        let previousLeftLogo = null;
        let previousRightLogo = null;
        const undoLeftLogoBtn = document.getElementById('undoLeftLogoBtn');
        const undoRightLogoBtn = document.getElementById('undoRightLogoBtn');

        document.getElementById('resetLeftLogoBtn')?.addEventListener('click', () => {
            showCustomConfirm("Are you sure you want to reset the Left Logo to default?", (confirmed) => {
                if (confirmed) {
                    const settings = JSON.parse(localStorage.getItem(settingsStorageKey) || '{}');
                    previousLeftLogo = settings.leftLogo; // Save before delete
                    delete settings.leftLogo;
                    localStorage.setItem(settingsStorageKey, JSON.stringify(settings));
                    if (undoLeftLogoBtn) undoLeftLogoBtn.style.display = 'inline-block';
                    showCustomAlert('Left logo reset to default. Please save settings if you made other changes.');
                }
            }, "Reset Logo");
        });

        undoLeftLogoBtn?.addEventListener('click', () => {
            if (previousLeftLogo) {
                const settings = JSON.parse(localStorage.getItem(settingsStorageKey) || '{}');
                settings.leftLogo = previousLeftLogo;
                localStorage.setItem(settingsStorageKey, JSON.stringify(settings));
                undoLeftLogoBtn.style.display = 'none';
                showCustomAlert('Left logo restored.', 'Undo Successful');
            }
        });

        document.getElementById('resetRightLogoBtn')?.addEventListener('click', () => {
            showCustomConfirm("Are you sure you want to reset the Right Logo to default?", (confirmed) => {
                if (confirmed) {
                    const settings = JSON.parse(localStorage.getItem(settingsStorageKey) || '{}');
                    previousRightLogo = settings.rightLogo; // Save before delete
                    delete settings.rightLogo;
                    localStorage.setItem(settingsStorageKey, JSON.stringify(settings));
                    if (undoRightLogoBtn) undoRightLogoBtn.style.display = 'inline-block';
                    showCustomAlert('Right logo reset to default. Please save settings if you made other changes.');
                }
            }, "Reset Logo");
        });

        undoRightLogoBtn?.addEventListener('click', () => {
            if (previousRightLogo) {
                const settings = JSON.parse(localStorage.getItem(settingsStorageKey) || '{}');
                settings.rightLogo = previousRightLogo;
                localStorage.setItem(settingsStorageKey, JSON.stringify(settings));
                undoRightLogoBtn.style.display = 'none';
                showCustomAlert('Right logo restored.', 'Undo Successful');
            }
        });

        saveBtn.addEventListener('click', saveSettings);
    }

    // ===================================================================================
    // 2. HELPER FUNCTION: GET ALL FORM DATA
    // ===================================================================================
    function getFormData() {
        const data = {};
        // *** FIX: Check if reportForm exists before trying to access its elements ***
        if (!reportForm) {
            return data; // Return empty object if not on a report page
        }
        const formElements = reportForm.elements;

        for (let i = 0; i < formElements.length; i++) {
            const element = formElements[i];
            if (element.id && element.type !== 'file' && element.tagName !== 'BUTTON' && element.name) {
                if (element.type === 'checkbox') {
                    data[element.id] = element.checked;
                } else {
                    data[element.id] = element.value;
                }
            }
        }
        data.images = selectedImages;
        return data;
    }

    // ===================================================================================
    // 3. IMAGE HANDLING (Function body remains the same)
    // ===================================================================================

    function handleImageUpload() {
        const maxImages = 6;
        if (selectedImages.length >= maxImages) {
            showCustomAlert(`You can only upload a maximum of ${maxImages} images.`, "Limit Reached");
            this.value = null; // Clear the file input selection
            return;
        }

        const files = Array.from(this.files);
        const spaceLeft = maxImages - selectedImages.length;
        const filesToProcess = files.slice(0, spaceLeft);

        if (files.length > spaceLeft) {
            showCustomAlert(`You can only add ${spaceLeft} more image(s). The first ${spaceLeft} file(s) will be added.`);
        }

        filesToProcess.forEach(file => {
            const reader = new FileReader();
            reader.onload = (e) => {
                // Double-check limit before pushing, in case of async operations
                if (selectedImages.length < maxImages) {
                    selectedImages.push(e.target.result);
                    refreshPreview(); // Refresh after each image is loaded
                }
            };
            reader.readAsDataURL(file);
        });

        this.value = null; // Clear the input after processing
    }

    function addImageToPreview(base64, index = selectedImages.length - 1) {
        const container = document.createElement("div");
        container.style.position = "relative";
        container.style.display = "inline-block";
        container.style.margin = "5px";
        container.draggable = true;
        container.dataset.index = index;

        const img = document.createElement("img");
        img.src = base64;
        img.style.maxHeight = "150px";
        img.style.border = "1px solid #ddd";
        img.style.borderRadius = "4px";

        const removeBtn = document.createElement("button");
        removeBtn.textContent = "×"; // Use × instead of X for better look
        removeBtn.style.position = "absolute";
        removeBtn.style.top = "5px";
        removeBtn.style.right = "5px";
        removeBtn.style.background = "rgba(220, 53, 69, 0.9)"; // Semi-transparent red
        removeBtn.style.color = "white";
        removeBtn.style.border = "2px solid white";
        removeBtn.style.borderRadius = "50%";
        removeBtn.style.width = "25px";
        removeBtn.style.height = "25px";
        removeBtn.style.cursor = "pointer";
        removeBtn.style.fontSize = "16px";
        removeBtn.style.fontWeight = "bold";
        removeBtn.style.display = "flex";
        removeBtn.style.alignItems = "center";
        removeBtn.style.justifyContent = "center";
        removeBtn.style.transition = "background-color 0.3s";
        removeBtn.onmouseover = () => removeBtn.style.background = "rgba(220, 53, 69, 1)";
        removeBtn.onmouseout = () => removeBtn.style.background = "rgba(220, 53, 69, 0.9)";
        removeBtn.onclick = function() {
            const idx = parseInt(container.dataset.index);
            selectedImages.splice(idx, 1);
            refreshPreview();
        };

        // Drag events
        container.addEventListener('dragstart', (e) => {
            // When dragging starts, store the index of the item being dragged.
            e.dataTransfer.setData('text/plain', container.dataset.index);
            // Make the dragged item semi-transparent for a visual cue.
            container.style.opacity = '0.5';
        });

        container.addEventListener('dragend', (e) => {
            // When dragging ends, restore the item's opacity.
            container.style.opacity = '1';
            // Clean up any lingering drag-over styles from all items.
            document.querySelectorAll('#preview > div').forEach(el => el.classList.remove('drag-over'));
        });

        container.addEventListener('dragover', (e) => {
            // This is necessary to allow a drop to occur.
            e.preventDefault();
        });

        container.addEventListener('dragenter', (e) => {
            // Add the visual indicator when dragging over an element.
            container.classList.add('drag-over');
        });

        container.addEventListener('dragleave', (e) => {
            // Remove the visual indicator when dragging leaves an element.
            container.classList.remove('drag-over');
        });

        container.addEventListener('drop', (e) => {
            e.preventDefault();
            // Remove the visual indicator on drop.
            container.classList.remove('drag-over');
            const draggedIndex = parseInt(e.dataTransfer.getData('text/plain'));
            const targetIndex = parseInt(container.dataset.index);
            if (draggedIndex !== targetIndex) {
                // If dropped on a different item, swap their positions in the array.
                [selectedImages[draggedIndex], selectedImages[targetIndex]] = [selectedImages[targetIndex], selectedImages[draggedIndex]];
                refreshPreview();
            }
        });

        container.appendChild(img);
        container.appendChild(removeBtn);
        previewDiv.appendChild(container);
    }

    function refreshPreview() {
        previewDiv.innerHTML = "";
        selectedImages.forEach((base64, idx) => addImageToPreview(base64, idx));

        // Disable the file input if the maximum number of images is reached.
        const maxImages = 6;
        if (imageInput) {
            if (selectedImages.length >= maxImages) {
                imageInput.disabled = true;
            } else {
                imageInput.disabled = false;
            }
        }
    }

    // ===================================================================================
    // VIDEO TO IMAGE FEATURE (NEW)
    // ===================================================================================
    function setupVideoToImage() {
        if (!imageInput) return;

        // 1. Create the "Video to Image" button dynamically
        const videoBtn = document.createElement('button');
        videoBtn.type = 'button';
        videoBtn.innerHTML = '📹 Video to Image';
        // Style matches generic bootstrap or your theme
        Object.assign(videoBtn.style, {
            marginLeft: '10px', cursor: 'pointer', backgroundColor: '#17a2b8', color: 'white',
            border: 'none', padding: '5px 10px', borderRadius: '4px', fontSize: '14px',
            display: 'inline-block', verticalAlign: 'middle'
        });

        // Insert after imageInput
        if (imageInput.parentNode) {
            imageInput.parentNode.insertBefore(videoBtn, imageInput.nextSibling);
        }

        // 2. Create hidden file input for video
        const videoInput = document.createElement('input');
        videoInput.type = 'file';
        videoInput.accept = 'video/*';
        videoInput.style.display = 'none';
        document.body.appendChild(videoInput);

        // 3. Create Modal for Video Playback
        const modal = document.createElement('div');
        Object.assign(modal.style, {
            display: 'none', position: 'fixed', zIndex: '10000', left: '0', top: '0',
            width: '100%', height: '100%', overflow: 'auto', backgroundColor: 'rgba(0,0,0,0.85)',
            justifyContent: 'center', alignItems: 'center', flexDirection: 'column'
        });

        const modalContent = document.createElement('div');
        Object.assign(modalContent.style, {
            backgroundColor: document.body.classList.contains('dark-mode') ? '#2c2c2c' : '#fff',
            color: document.body.classList.contains('dark-mode') ? '#fff' : '#000',
            padding: '20px', borderRadius: '8px', maxWidth: '90%', maxHeight: '90%',
            display: 'flex', flexDirection: 'column', alignItems: 'center', boxShadow: '0 4px 8px rgba(0,0,0,0.2)'
        });

        const videoPlayer = document.createElement('video');
        videoPlayer.controls = true;
        // Enable playsinline for mobile
        videoPlayer.setAttribute('playsinline', '');
        Object.assign(videoPlayer.style, {
            maxWidth: '100%', maxHeight: '60vh', marginBottom: '15px', border: '1px solid #ddd',
            transition: 'transform 0.3s ease'
        });

        const btnContainer = document.createElement('div');
        btnContainer.style.display = 'flex';
        btnContainer.style.gap = '10px';
        btnContainer.style.position = 'relative'; // Para gumana ang z-index
        btnContainer.style.zIndex = '10'; // Siguradong nasa ibabaw ng video
        
        const rotateBtn = document.createElement('button');
        rotateBtn.textContent = '🔄 Rotate';
        Object.assign(rotateBtn.style, {
            padding: '10px 20px', fontSize: '16px', cursor: 'pointer',
            backgroundColor: '#17a2b8', color: 'white', border: 'none', borderRadius: '5px'
        });

        const captureBtn = document.createElement('button');
        captureBtn.textContent = '📸 Capture Frame';
        Object.assign(captureBtn.style, {
            padding: '10px 20px', fontSize: '16px', cursor: 'pointer',
            backgroundColor: '#28a745', color: 'white', border: 'none', borderRadius: '5px'
        });

        const closeBtn = document.createElement('button');
        closeBtn.textContent = 'Close';
        closeBtn.id = 'closeVideoBtn'; // For styling
        Object.assign(closeBtn.style, {
            padding: '10px 20px', fontSize: '16px', cursor: 'pointer',
            backgroundColor: '#dc3545', color: 'white', border: 'none', borderRadius: '5px'
        });

        btnContainer.appendChild(rotateBtn);
        btnContainer.appendChild(captureBtn);
        btnContainer.appendChild(closeBtn);
        modalContent.appendChild(videoPlayer);
        modalContent.appendChild(btnContainer);
        modal.appendChild(modalContent);
        document.body.appendChild(modal);

        // 4. Event Listeners
        let currentRotation = 0;

        rotateBtn.addEventListener('click', () => {
            currentRotation = (currentRotation + 90) % 360;
            videoPlayer.style.transform = `rotate(${currentRotation}deg)`;
            
            // Adjust margin para hindi matabunan ang buttons kapag nakatayo (portrait) ang video
            if (currentRotation % 180 !== 0) {
                const offset = Math.max(0, (videoPlayer.offsetWidth - videoPlayer.offsetHeight) / 2);
                videoPlayer.style.marginBottom = `${15 + offset}px`;
            } else {
                videoPlayer.style.marginBottom = '15px';
            }
        });

        videoBtn.addEventListener('click', () => videoInput.click());

        videoInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                // Warning kapag lagpas 1.5GB ang video (optional safety check)
                const sizeLimit = 1.5 * 1024 * 1024 * 1024; // 1.5GB
                if (file.size > sizeLimit) {
                    showCustomAlert("⚠️ Warning: Malaki ang video file na ito (higit sa 1.5GB). Maaaring bumagal ng konti ang browser.", "Large File");
                }

                const fileURL = URL.createObjectURL(file);
                videoPlayer.src = fileURL;
                modal.style.display = 'flex';
                currentRotation = 0;
                videoPlayer.style.transform = 'rotate(0deg)';
                videoPlayer.style.marginBottom = '15px';
                videoPlayer.play();
            }
            videoInput.value = null; 
        });

        captureBtn.addEventListener('click', () => {
            const canvas = document.createElement('canvas');
            
            if (currentRotation === 90 || currentRotation === 270) {
                canvas.width = videoPlayer.videoHeight;
                canvas.height = videoPlayer.videoWidth;
            } else {
                canvas.width = videoPlayer.videoWidth;
                canvas.height = videoPlayer.videoHeight;
            }

            const ctx = canvas.getContext('2d');
            ctx.translate(canvas.width / 2, canvas.height / 2);
            ctx.rotate(currentRotation * Math.PI / 180);
            ctx.drawImage(videoPlayer, -videoPlayer.videoWidth / 2, -videoPlayer.videoHeight / 2);
            const dataURL = canvas.toDataURL('image/png');
            
            if (selectedImages.length >= 6) {
                showCustomAlert("Maximum of 6 images reached.", "Limit Reached");
            } else {
                selectedImages.push(dataURL);
                refreshPreview();
                // Visual feedback
                const originalText = captureBtn.textContent;
                captureBtn.textContent = '✅ Captured!';
                setTimeout(() => captureBtn.textContent = originalText, 1000);
            }
        });

        closeBtn.addEventListener('click', () => {
            modal.style.display = 'none';
            videoPlayer.pause();
            if (videoPlayer.src) {
                URL.revokeObjectURL(videoPlayer.src);
            }
            videoPlayer.src = '';
            currentRotation = 0;
            videoPlayer.style.transform = 'rotate(0deg)';
            videoPlayer.style.marginBottom = '15px';
        });
    }

    function saveRecordToLocalDB(silent = false) {
        const data = getFormData();
        if (!data.patientName || !data.patientName.trim()) {
            if (!silent) showCustomAlert('Please enter a patient name before saving.', 'Missing Information');
            return;
        }

        const dbKey = 'entRecordsDB';
        const allRecords = JSON.parse(localStorage.getItem(dbKey) || '[]');
        
        const newRecord = {
            id: `rec_${Date.now()}`,
            patientName: data.patientName,
            reportType: currentReportType,
            timestamp: new Date().toISOString(),
            data: data
        };

        allRecords.push(newRecord);
        localStorage.setItem(dbKey, JSON.stringify(allRecords));
        if (!silent) showCustomAlert(`Record for ${data.patientName} saved successfully to the browser's local database.`, 'Saved');
    }

    // NEW: Function to show saved records in a modal
    function showSavedRecordsModal() {
        const dbKey = 'entRecordsDB';
        const allRecords = JSON.parse(localStorage.getItem(dbKey) || '[]');

        // Create modal overlay
        const modalOverlay = document.createElement('div');
        Object.assign(modalOverlay.style, {
            position: 'fixed', top: '0', left: '0', width: '100%', height: '100%',
            backgroundColor: 'rgba(0,0,0,0.7)', zIndex: '9999', display: 'flex',
            justifyContent: 'center', alignItems: 'center'
        });

        // Create modal content
        const modalContent = document.createElement('div');
        Object.assign(modalContent.style, {
            backgroundColor: document.body.classList.contains('dark-mode') ? '#1e1e1e' : '#fff',
            color: document.body.classList.contains('dark-mode') ? '#fff' : '#000',
            padding: '20px', borderRadius: '8px', width: '90%', maxWidth: '600px',
            maxHeight: '80vh', overflowY: 'auto', boxShadow: '0 4px 6px rgba(0,0,0,0.3)'
        });

        const title = document.createElement('h2');
        title.textContent = 'Saved Patient Records';
        title.style.marginTop = '0';

        const closeBtn = document.createElement('button');
        closeBtn.textContent = 'Close';
        closeBtn.style.float = 'right';
        closeBtn.style.padding = '5px 10px';
        closeBtn.style.cursor = 'pointer';
        closeBtn.onclick = () => document.body.removeChild(modalOverlay);

        // Search Input
        const searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.placeholder = 'Search patient name...';
        searchInput.style.width = '100%';
        searchInput.style.padding = '10px';
        searchInput.style.marginBottom = '15px';
        searchInput.style.marginTop = '10px';
        searchInput.style.boxSizing = 'border-box';
        searchInput.style.borderRadius = '4px';
        searchInput.style.border = '1px solid #ccc';
        if (document.body.classList.contains('dark-mode')) {
            searchInput.style.backgroundColor = '#2c2c2c';
            searchInput.style.color = '#fff';
            searchInput.style.border = '1px solid #444';
        }

        // Bulk Actions Container
        const bulkActionsContainer = document.createElement('div');
        bulkActionsContainer.style.display = 'flex';
        bulkActionsContainer.style.justifyContent = 'space-between';
        bulkActionsContainer.style.alignItems = 'center';
        bulkActionsContainer.style.marginBottom = '10px';
        bulkActionsContainer.style.padding = '0 5px';

        const selectAllLabel = document.createElement('label');
        selectAllLabel.style.display = 'flex';
        selectAllLabel.style.alignItems = 'center';
        selectAllLabel.style.cursor = 'pointer';

        const selectAllCheckbox = document.createElement('input');
        selectAllCheckbox.type = 'checkbox';
        selectAllCheckbox.style.marginRight = '8px';
        
        selectAllLabel.appendChild(selectAllCheckbox);
        selectAllLabel.appendChild(document.createTextNode('Select All'));

        const deleteSelectedBtn = document.createElement('button');
        deleteSelectedBtn.textContent = 'Delete Selected';
        deleteSelectedBtn.style.padding = '5px 10px';
        deleteSelectedBtn.style.backgroundColor = '#dc3545';
        deleteSelectedBtn.style.color = 'white';
        deleteSelectedBtn.style.border = 'none';
        deleteSelectedBtn.className = 'btn-danger'; // Use new class
        deleteSelectedBtn.style.borderRadius = '4px';
        deleteSelectedBtn.style.cursor = 'pointer';
        deleteSelectedBtn.style.display = 'none'; // Hidden by default

        bulkActionsContainer.appendChild(selectAllLabel);
        bulkActionsContainer.appendChild(deleteSelectedBtn);

        const listContainer = document.createElement('div');

        function renderList(records) {
            listContainer.innerHTML = '';
            if (records.length === 0) {
                listContainer.innerHTML = '<p>No saved records found.</p>';
                return;
            }
            
            // Reset Select All when list changes
            selectAllCheckbox.checked = false;
            deleteSelectedBtn.style.display = 'none';

            // Sort by patient name alphabetically (A-Z) instead of date
            records.sort((a, b) => {
                const nameA = (a.patientName || '').toLowerCase();
                const nameB = (b.patientName || '').toLowerCase();
                return nameA.localeCompare(nameB);
            });
            
            const ul = document.createElement('ul');
            ul.style.listStyle = 'none';
            ul.style.padding = '0';

            records.forEach(record => {
                const li = document.createElement('li');
                li.style.borderBottom = '1px solid #ccc';
                li.style.padding = '10px';
                li.style.display = 'flex';
                li.style.justifyContent = 'space-between';
                li.style.alignItems = 'center';

                // Container for Checkbox and Text
                const leftDiv = document.createElement('div');
                leftDiv.style.display = 'flex';
                leftDiv.style.alignItems = 'center';

                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.className = 'record-checkbox';
                checkbox.style.marginRight = '10px';
                checkbox.dataset.id = record.id || '';
                checkbox.dataset.timestamp = record.timestamp;
                
                checkbox.addEventListener('change', () => {
                    const allCheckboxes = listContainer.querySelectorAll('.record-checkbox');
                    const checkedCount = listContainer.querySelectorAll('.record-checkbox:checked').length;
                    deleteSelectedBtn.style.display = checkedCount > 0 ? 'block' : 'none';
                    deleteSelectedBtn.textContent = `Delete Selected (${checkedCount})`;
                    selectAllCheckbox.checked = checkedCount === allCheckboxes.length && allCheckboxes.length > 0;
                });

                const dateStr = new Date(record.timestamp).toLocaleString();
                const textDiv = document.createElement('div');
                textDiv.innerHTML = `<strong>${record.patientName}</strong><br><small>${dateStr} - ${record.reportType}</small>`;

                leftDiv.appendChild(checkbox);
                leftDiv.appendChild(textDiv);
                li.appendChild(leftDiv);

                const btnContainer = document.createElement('div');
                btnContainer.style.display = 'flex';
                btnContainer.style.gap = '10px';

                const loadBtn = document.createElement('button');
                loadBtn.textContent = 'Load';
                loadBtn.style.padding = '5px 15px';
                loadBtn.style.cursor = 'pointer';
                loadBtn.style.backgroundColor = '#28a745';
                loadBtn.style.color = 'white';
                loadBtn.style.border = 'none';
                loadBtn.style.borderRadius = '4px';
                loadBtn.onclick = () => {
                    loadDataIntoForm(record.data, true, () => {
                        document.body.removeChild(modalOverlay);
                    });
                };

                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = 'Delete';
                deleteBtn.style.padding = '5px 15px';
                deleteBtn.style.cursor = 'pointer';
                deleteBtn.style.backgroundColor = '#dc3545';
                deleteBtn.style.color = 'white';
                deleteBtn.style.border = 'none';
                deleteBtn.className = 'btn-danger'; // Use new class
                deleteBtn.style.borderRadius = '4px';
                deleteBtn.onclick = () => {
                    showCustomConfirm(`Are you sure you want to delete the record for ${record.patientName}?`, (confirmed) => {
                        if (confirmed) {
                        // Update LocalStorage
                        const currentStored = JSON.parse(localStorage.getItem(dbKey) || '[]');
                        const updatedStored = currentStored.filter(r => (r.id && record.id) ? r.id !== record.id : r.timestamp !== record.timestamp);
                        localStorage.setItem(dbKey, JSON.stringify(updatedStored));
                        
                        // Update in-memory array
                        const memIndex = allRecords.findIndex(r => (r.id && record.id) ? r.id === record.id : r.timestamp === record.timestamp);
                        if (memIndex > -1) allRecords.splice(memIndex, 1);

                        // Refresh list based on current search term
                        const term = searchInput.value.toLowerCase();
                        const filtered = allRecords.filter(r => 
                            (r.patientName && r.patientName.toLowerCase().includes(term)) ||
                            (r.reportType && r.reportType.toLowerCase().includes(term))
                        );
                        renderList(filtered);
                        }
                    }, "Delete Record");
                };

                btnContainer.appendChild(loadBtn);
                btnContainer.appendChild(deleteBtn);
                li.appendChild(btnContainer);
                ul.appendChild(li);
            });
            listContainer.appendChild(ul);
        }

        // Select All Logic
        selectAllCheckbox.addEventListener('change', (e) => {
            const checkboxes = listContainer.querySelectorAll('.record-checkbox');
            checkboxes.forEach(cb => cb.checked = e.target.checked);
            
            const checkedCount = e.target.checked ? checkboxes.length : 0;
            deleteSelectedBtn.style.display = checkedCount > 0 ? 'block' : 'none';
            deleteSelectedBtn.textContent = `Delete Selected (${checkedCount})`;
        });

        // Delete Selected Logic
        deleteSelectedBtn.addEventListener('click', () => {
            const checkedBoxes = listContainer.querySelectorAll('.record-checkbox:checked');
            if (checkedBoxes.length === 0) return;

            showCustomConfirm(`Are you sure you want to delete ${checkedBoxes.length} selected record(s)?`, (confirmed) => {
                if (confirmed) {
                checkedBoxes.forEach(cb => {
                    const id = cb.dataset.id;
                    const timestamp = cb.dataset.timestamp;
                    // Remove from memory array
                    const memIndex = allRecords.findIndex(r => (r.id && id) ? r.id === id : r.timestamp === timestamp);
                    if (memIndex > -1) allRecords.splice(memIndex, 1);
                });

                // Save updated list to LocalStorage
                localStorage.setItem(dbKey, JSON.stringify(allRecords));

                // Refresh list based on current search term
                const term = searchInput.value.toLowerCase();
                const filtered = allRecords.filter(r => 
                    (r.patientName && r.patientName.toLowerCase().includes(term)) ||
                    (r.reportType && r.reportType.toLowerCase().includes(term))
                );
                renderList(filtered);
                }
            }, "Delete Selected");
        });

        searchInput.addEventListener('input', (e) => {
            const term = e.target.value.toLowerCase();
            const filtered = allRecords.filter(r => 
                (r.patientName && r.patientName.toLowerCase().includes(term)) ||
                (r.reportType && r.reportType.toLowerCase().includes(term))
            );
            renderList(filtered);
        });

        renderList(allRecords);

        modalContent.appendChild(closeBtn);
        modalContent.appendChild(title);
        modalContent.appendChild(searchInput);
        modalContent.appendChild(bulkActionsContainer);
        modalContent.appendChild(listContainer);
        modalOverlay.appendChild(modalContent);
        document.body.appendChild(modalOverlay);
    }

    // ===================================================================================
    // 6. CLEAR FORM FUNCTION
    // ===================================================================================
    // New helper function to clear form without confirmation
    function clearFormWithoutConfirmation() {
        // Reset all form elements
        if (reportForm) { // Ensure reportForm exists before trying to access its elements
            const formElements = reportForm.elements;
            for (let i = 0; i < formElements.length; i++) {
                const element = formElements[i];
                if (element.type !== 'file' && element.tagName !== 'BUTTON') {
                    element.value = '';
                }
            }
            // Clear images
            selectedImages = [];
            refreshPreview();
        }
    }

    function clearForm(withConfirmation = false) {
        // *** FIX: Prevent error on pages without a form ***
        if (!reportForm) {
            console.warn("clearForm called on a page with no report form.");
            return;
        }

        if (withConfirmation) {
            showCustomConfirm('Are you sure you want to clear all form data? This cannot be undone.', (confirmed) => {
                if (confirmed) clearFormWithoutConfirmation();
            }, "Clear Form");
        } else {
            clearFormWithoutConfirmation();
        }
    }


    // Helper function to get today's date in YYYY-MM-DD format
    function getTodayDate() {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0'); // Months are 0-indexed
        const dd = String(today.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    // Initialize date field if it exists and is empty
    const procedureDateInput = document.getElementById('procedureDate');
    if (procedureDateInput && !procedureDateInput.value) {
        procedureDateInput.value = getTodayDate();
    }

    // Function to generate Nasal Findings HTML
    function getNasalFindingsHtml(data) {
        return `
            <h3 style="font-size: 15px; margin: 10px 0 5px 0; border-bottom: 1px solid var(--border-color, #eee); padding-bottom: 3px;">Nasal Findings</h3>
            <p style="margin: 0;"><strong>Septum:</strong> ${data.septum || 'Normal'}</p>
            <p style="margin: 0;"><strong>Discharge:</strong> ${data.discharge || 'None'}</p>
            <p style="margin: 0;"><strong>Mucosa:</strong> ${data.mucosa || 'Normal'}</p>
            <p style="margin: 0;"><strong>Inferior Turbinate:</strong> ${data.it || 'Normal'}</p>
            <p style="margin: 0;"><strong>Middle Turbinate:</strong> ${data.mt || 'Normal'}</p>
            <p style="margin: 0;"><strong>Middle Meatus:</strong> ${data.mm || 'Clear'}</p>
            <p style="margin: 0;"><strong>Inferior Meatus:</strong> ${data.im || 'Clear'}</p>
            <p style="margin: 0;"><strong>Ostiomeatal Complex:</strong> ${data.omc || 'Normal'}</p>
            <p style="margin: 0;"><strong>Nasopharynx:</strong> ${data.nasopharynx || 'Normal'}</p>
        `;
    }

    // Function to generate Laryngeal Findings HTML
    function getLaryngealFindingsHtml(data) {
        return `
            <h3 style="font-size: 15px; margin: 10px 0 5px 0; border-bottom: 1px solid var(--border-color, #eee); padding-bottom: 3px;">Laryngeal Findings</h3>
            <p style="margin: 0;"><strong>Epiglottis:</strong> ${data.epiglottis || 'Normal'}</p>
            <p style="margin: 0;"><strong>Vallecula:</strong> ${data.vallecula || 'Clear'}</p>
            <p style="margin: 0;"><strong>Pyriform Sinuses:</strong> ${data.pyriformSinuses || 'Clear, Normal'}</p>
            <p style="margin: 0;"><strong>Arytenoids:</strong> ${data.arytenoids || 'Mobile'}</p>
            <p style="margin: 0;"><strong>False Vocal Cords:</strong> ${data.falseVocalCords || 'Normal'}</p>
            <p style="margin: 0;"><strong>True Vocal Cords:</strong> ${data.trueVocalCords || 'Normal'}</p>
            <p style="margin: 0;"><strong>Vocal Cord Mobility:</strong> ${data.vocalCordMobility || 'Symmetrical and mobile'}</p>
            <p style="margin: 0;"><strong>Subglottis:</strong> ${data.subglottis || 'Normal'}</p>
        `;
    }

    /**
     * Converts an image URL to a base64 data URI.
     * This is crucial for html2canvas to reliably render local images.
     * @param {string} url The URL of the image.
     * @returns {Promise<string>} A promise that resolves with the base64 data URI.
     */
    function imageToBase64(url) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            // img.crossOrigin = 'Anonymous'; // REMOVED: Causes issues with local file:// protocol
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0);
                try {
                    const dataURL = canvas.toDataURL('image/png');
                    resolve(dataURL);
                } catch (e) {
                    console.warn("Image taint check failed. Returning empty to prevent canvas taint.", e);
                    resolve(''); // Return empty string so PDF generation succeeds (even without logo)
                }
            };
            img.onerror = (error) => {
                console.error(`Failed to load image at: ${url}`, error);
                // Resolve with an empty string or a placeholder if the image fails to load
                resolve(''); 
            };
            img.src = url;
        });
    }

    // NEW: Helper function to build the image column HTML
    function buildImageColumnHtml() {
        if (selectedImages.length === 0) {
            return '';
        }

        // Limit to a maximum of 6 images and ensure they are valid strings
        const imagesToPrint = selectedImages.filter(img => typeof img === 'string' && img.length > 0).slice(0, 6);
        const numImages = imagesToPrint.length;

        // Define the maximum available height for the image panel in pixels.
        // This value is an estimation based on an A4 page (297mm height),
        // accounting for header, signature, and margins.
        // A4 height is approx 1122px at 96dpi.
        // We need to leave space for header (~100px), report title (~30px),
        // print-layout-container padding/margin (~30px), and signature (~100px).
        // So, roughly 1122 - 100 - 30 - 30 - 100 = 862px available for the main content area.
        // The image panel (flex:5) will share this height with the content panel (flex:7).
        // Let's set a max height for the image column to ensure it doesn't push content.
        const maxImagePanelHeightPx = 800; // This value might need fine-tuning
        const imageGapPx = 10; // Gap between images

        let individualImageMaxHeightPx = maxImagePanelHeightPx;
        if (numImages > 0) {
            const totalGaps = (numImages - 1) * imageGapPx;
            individualImageMaxHeightPx = (maxImagePanelHeightPx - totalGaps) / numImages;
        }
        
        individualImageMaxHeightPx = Math.max(individualImageMaxHeightPx, 60); // Minimum 60px height

        // NEW APPROACH: Create a container for each image with a fixed height.
        // The image inside will have 100% width of this container and auto height.
        // This ensures all images have the same width visually.
        const imageElements = imagesToPrint.map(base64 => 
            `
            <div class="image-container" style="width: 100%; height: ${individualImageMaxHeightPx}px; margin-bottom: ${imageGapPx}px; display: flex; justify-content: center; align-items: center; background-color: var(--image-bg, #f0f0f0); border-radius: 4px; overflow: hidden;">
                <img src="${base64}" alt="Endoscopy Image" style="max-width: 100%; max-height: 100%; object-fit: contain;">
            </div>
            `
        ).join('');

        return `
            <h3 style="font-size: 15px; margin: 10px 0 5px 0; border-bottom: 1px solid var(--border-color, #eee); padding-bottom: 3px;">Endoscopy Images (${numImages})</h3>
            <div class="image-column" style="max-height: ${maxImagePanelHeightPx}px; overflow: hidden; display: flex; flex-direction: column;">
                ${imageElements}
            </div>
        `;
    }

    // Helper to build all report sections
    function buildReportSections(data, findingsHtml) {
        const reportContent = `
            <h3 style="font-size: 15px; margin: 10px 0 5px 0; border-bottom: 1px solid var(--border-color, #eee); padding-bottom: 3px;">Patient Information</h3>
            <p style="margin: 0 0 4px 0;"><strong>Name:</strong> ${data.patientName || 'N/A'}</p>
            <p style="margin: 0 0 4px 0;"><strong>Age:</strong> ${data.patientAge || 'N/A'}</p>
            <p style="margin: 0 0 4px 0;"><strong>Sex:</strong> ${data.patientSex || 'N/A'}</p>
            <p style="margin: 0 0 4px 0;"><strong>Date:</strong> ${data.procedureDate || getTodayDate()}</p>
            ${data.referringPhysician ? `<p style="margin: 0 0 4px 0;"><strong>Referring Physician:</strong> ${data.referringPhysician}</p>` : ''}
            
            <h3 style="font-size: 15px; margin: 10px 0 5px 0; border-bottom: 1px solid var(--border-color, #eee); padding-bottom: 3px;">Procedure Details</h3>
            <p style="margin: 0 0 4px 0;"><strong>Type:</strong> ${data.endoscopyType || 'N/A'}</p>
            <p style="margin: 0 0 4px 0;"><strong>Indication:</strong> ${data.indication || 'N/A'}</p>
            <p style="margin: 0 0 4px 0;"><strong>Anesthesia:</strong> ${data.anesthesiaUsed || 'N/A'}</p>
            
            ${findingsHtml}
            
            <h3 style="font-size: 15px; margin: 10px 0 5px 0; border-bottom: 1px solid var(--border-color, #eee); padding-bottom: 3px;">Impression / Diagnosis</h3>
            <p style="margin: 0 0 4px 0;">${data.impression || 'N/A'}</p>

            <h3 style="font-size: 15px; margin: 10px 0 5px 0; border-bottom: 1px solid var(--border-color, #eee); padding-bottom: 3px;">Recommendation / Plan</h3>
            <p style="margin: 0 0 4px 0;">${data.recommendation || 'N/A'}</p>
        `;

        // NOTE: imageContainerHTML is removed from here as it's handled by addImagesToPdf

        const physicianSignature = `
            <div class="doctor-signature-section" style="margin-top: 20px; text-align: left; page-break-inside: avoid;">
                ${data.doctorSignature ? `<img src="${data.doctorSignature}" alt="Signature" style="height: 50px; width: auto; border-bottom: 1px solid var(--text-color, #333);"><br>` : '<div style="height: 50px; width: 200px; border-bottom: 1px solid var(--text-color, #333);"></div><br>'}
                <strong style="margin: 0; padding: 0; font-size: 13px;">${data.physician || ''}</strong><br>
                <span style="margin: 0; padding: 0; font-size: 11px;">Attending Physician</span>
            </div>
        `;

        // Return only the content and signature, images are handled separately
        return { reportContent, physicianSignature };
    }

    /**
     * Prepares the content and triggers the native browser print dialog.
     * This allows the user to choose their printer and settings.
     */
    function handleNativePrint() {
        // This function is now synchronous and much simpler.
        const data = getFormData();
        const pageTitle = document.title;
        let findingsHtml = '';
        let reportTypeDisplay = '';

        if (pageTitle.includes('Nasal')) {
            findingsHtml = getNasalFindingsHtml(data);
            reportTypeDisplay = 'NASAL ENDOSCOPY REPORT';
        } else if (pageTitle.includes('Laryngeal')) {
            findingsHtml = getLaryngealFindingsHtml(data);
            reportTypeDisplay = 'LARYNGEAL ENDOSCOPY REPORT';
        }

        // Build the report sections
        const { reportContent, physicianSignature } = buildReportSections(data, findingsHtml);

        // Load settings
        const savedSettings = JSON.parse(localStorage.getItem('clinicSettings') || '{}');

        // Get Styling Settings with defaults
        const headerFont = savedSettings.headerFontFamily || 'Arial, sans-serif';
        const logoSize = savedSettings.logoSize || '120';
        const hospSize = savedSettings.hospitalNameFontSize || '26';
        const hospBold = (savedSettings.hospitalNameBold !== false) ? 'bold' : 'normal';
        const subSize = savedSettings.subtitleFontSize || '14';
        const subBold = (savedSettings.subtitleBold === true) ? 'bold' : 'normal';
        const clinicSize = savedSettings.clinicNameFontSize || '20';
        const clinicBold = (savedSettings.clinicNameBold !== false) ? 'bold' : 'normal';
        const addrSize = savedSettings.addressFontSize || '12';
        const addrBold = (savedSettings.addressBold === true) ? 'bold' : 'normal';

        // Use DOM manipulation for robust header updates
        const headerTemplate = document.getElementById('printHeaderTemplate');
        const tempHeaderDiv = document.createElement('div');
        tempHeaderDiv.innerHTML = headerTemplate.innerHTML;

        // Update Logos for Native Print
        const imgs = tempHeaderDiv.querySelectorAll('img');
        imgs.forEach(img => {
            if (img.alt === 'Left Logo') {
                img.src = savedSettings.leftLogo || 'image/rmci-logo.png';
            } else if (img.alt === 'Right Logo') {
                img.src = savedSettings.rightLogo || 'image/ent-logo.webp';
            }
            img.style.width = `${logoSize}px`;
            img.style.height = `${logoSize}px`;
            img.style.display = 'block'; // Ensure visibility
        });

        // Get selected hospital header from settings
        const selectedHospital = savedSettings.hospitalHeader || 'rever';
        
        const textBlock = tempHeaderDiv.querySelector('.header-text-block');
        if (textBlock) textBlock.style.fontFamily = headerFont;

        if (textBlock) {
            if (selectedHospital === 'custom') {
                const customText = (savedSettings.customHeaderText || '').replace(/\n/g, '<br>');
                textBlock.innerHTML = `<div style="font-weight: bold; font-size: 14px; margin-bottom: 5px; line-height: 1.2; text-align: center;">${customText}</div>`;
            } else {
                let hospitalNameLine = 'REVER MEDICAL CENTER INC.';
                if (selectedHospital === 'capitol') {
                    hospitalNameLine = 'CAPITOL UNIVERSITY MEDICAL CENTER';
                }

                const clinicName = savedSettings.clinicName || 'JARDIN MENTOR CLINIC';
                const address = savedSettings.clinicAddress || 'Zone 4 Capunuyan Aplaya, Jasaan Misamis Oriental';
                const rehabTextRaw = savedSettings.rehabCenterText !== undefined ? savedSettings.rehabCenterText : 'MINDANAO EAR, NOSE, THROAT OUT-PATIENT REHABILITATION CENTER\n(MENTOR)';
                const rehabText = rehabTextRaw.replace(/\n/g, '<br>');

                textBlock.innerHTML = `
                    <div style="margin-bottom: 5px; line-height: 1.2; text-align: center;">
                        <span class="hospital-name-span" style="font-weight: ${hospBold}; font-size: ${hospSize}px; white-space: nowrap;">${hospitalNameLine}</span><br>
                        <span class="subtitle-span" style="font-weight: ${subBold}; font-size: ${subSize}px; white-space: nowrap;">
                            ${rehabText}
                        </span><br>
                        <span style="font-weight: ${clinicBold}; font-size: ${clinicSize}px;">${clinicName}</span><br>
                        <span style="font-weight: ${addrBold}; font-size: ${addrSize}px;">${address}</span>
                    </div>
                `;
            }
        }
        
        const headerHTML = tempHeaderDiv.innerHTML;
        
        // NEW: Build the image column HTML
        const imageColumnHTML = buildImageColumnHtml();

        const finalHtml = `
            ${headerHTML}
            <h2 style="text-align: center; font-size: 18px; margin: 0;">${reportTypeDisplay}</h2>
            <div class="print-layout-container" style="display: flex; gap: 15px; font-size: 12px; padding: 0 15px; margin-bottom: 10px; line-height: 1.3; color: black; height: 850px; overflow: hidden;">
                <div class="print-content-panel" style="flex: 5; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between;">
                    ${reportContent}
                    ${physicianSignature}
                </div>
                <div class="print-image-panel" style="flex: 7; overflow: hidden;">
                    ${imageColumnHTML}
                </div>
            </div>
        `;

        // 1. Populate the hidden div that the browser will use for printing
        // RESET STYLES: Ensure no leftover styles from PDF generation (like fixed width) affect native print
        printDiv.style.cssText = ''; 
        
        printDiv.innerHTML = finalHtml;
        printDiv.style.display = 'block';

        // NEW: Adjust font size for Native Print to prevent clipping
        const hospitalNameSpanNative = printDiv.querySelector('.hospital-name-span');
        const subtitleSpanNative = printDiv.querySelector('.subtitle-span');
        const textBlockContainerNative = printDiv.querySelector('.header-text-block');
        adjustFontSizeToFit(hospitalNameSpanNative, textBlockContainerNative);
        adjustFontSizeToFit(subtitleSpanNative, textBlockContainerNative);

        // 2. Directly call the browser's print dialog. This blocks the script.
        window.print();

        // 3. This code runs AFTER the print dialog is closed.
        printDiv.style.display = 'none';
        printDiv.innerHTML = ''; // Clean up the print content
    }

    async function printReport(options = {}) {
        const { isForEmail = false, paperFormat = 'A4', showPreview = false } = options;
        
        // Auto-save (Silent)
        try { saveRecordToLocalDB(true); } catch (e) { console.warn("Auto-save failed:", e); }

        // Show spinner
        if (loadingSpinner) loadingSpinner.style.display = 'flex';

        const data = getFormData();
        const pageTitle = document.title; // e.g., "Nasal Endoscopy Report" or "Laryngeal Endoscopy Report"
        let findingsHtml = '';
        let reportTypeDisplay = '';
        let pdfFilename = 'Endoscopy_Report.pdf';

        if (pageTitle.includes('Nasal')) {
            findingsHtml = getNasalFindingsHtml(data);
            reportTypeDisplay = 'NASAL ENDOSCOPY REPORT';
            pdfFilename = `${data.patientName ? data.patientName.replace(/\s/g, '_') : 'Nasal'}_Endoscopy_Report.pdf`;
        } else if (pageTitle.includes('Laryngeal')) {
            findingsHtml = getLaryngealFindingsHtml(data);
            reportTypeDisplay = 'LARYNGEAL ENDOSCOPY REPORT';
            pdfFilename = `${data.patientName ? data.patientName.replace(/\s/g, '_') : 'Laryngeal'}_Endoscopy_Report.pdf`;
        }

        // Ensure savedSettings is available
        const savedSettings = JSON.parse(localStorage.getItem('clinicSettings') || '{}');

        // Get Styling Settings with defaults
        const headerFont = savedSettings.headerFontFamily || 'Arial, sans-serif';
        const logoSize = savedSettings.logoSize || '120';
        const hospSize = savedSettings.hospitalNameFontSize || '26';
        const hospBold = (savedSettings.hospitalNameBold !== false) ? 'bold' : 'normal';
        const subSize = savedSettings.subtitleFontSize || '14';
        const subBold = (savedSettings.subtitleBold === true) ? 'bold' : 'normal';
        const clinicSize = savedSettings.clinicNameFontSize || '20';
        const clinicBold = (savedSettings.clinicNameBold !== false) ? 'bold' : 'normal';
        const addrSize = savedSettings.addressFontSize || '12';
        const addrBold = (savedSettings.addressBold === true) ? 'bold' : 'normal';

        // Convert both logos to base64 to ensure they appear in the PDF
        const leftLogoBase64 = await imageToBase64(savedSettings.leftLogo || 'image/rmci-logo.png');
        const rightLogoBase64 = await imageToBase64(savedSettings.rightLogo || 'image/ent-logo.webp');

        // --- NEW: Custom Header Image Logic ---
        // Set this to your image path (e.g., 'image/banner.png') to add a custom header image
        const customHeaderPath = ''; 
        let customHeaderHtml = '';
        if (customHeaderPath) {
            const headerBase64 = await imageToBase64(customHeaderPath);
            // Adjust styling as needed. width: 100% ensures it spans the page width.
            customHeaderHtml = `<img src="${headerBase64}" alt="Header" style="width: 100%; height: auto; display: block; margin-bottom: 10px;">`;
        }

        // Use DOM manipulation for robust header updates in PDF
        const headerTemplate = document.getElementById('printHeaderTemplate');
        const tempHeaderDiv = document.createElement('div');
        tempHeaderDiv.innerHTML = headerTemplate.innerHTML;

        // Get selected hospital header from settings
        const selectedHospital = savedSettings.hospitalHeader || 'rever';
        
        const textBlock = tempHeaderDiv.querySelector('.header-text-block');
        if (textBlock) textBlock.style.fontFamily = headerFont;

        if (textBlock) {
            if (selectedHospital === 'custom') {
                const customText = (savedSettings.customHeaderText || '').replace(/\n/g, '<br>');
                textBlock.innerHTML = `<div style="font-weight: bold; font-size: 14px; margin-bottom: 5px; line-height: 1.2; text-align: center;">${customText}</div>`;
            } else {
                let hospitalNameLine = 'REVER MEDICAL CENTER INC.';
                if (selectedHospital === 'capitol') {
                    hospitalNameLine = 'CAPITOL UNIVERSITY MEDICAL CENTER';
                }

                const clinicName = savedSettings.clinicName || 'JARDIN MENTOR CLINIC';
                const address = savedSettings.clinicAddress || 'Zone 4 Capunuyan Aplaya, Jasaan Misamis Oriental';
                const rehabTextRaw = savedSettings.rehabCenterText !== undefined ? savedSettings.rehabCenterText : 'MINDANAO EAR, NOSE, THROAT OUT-PATIENT REHABILITATION CENTER\n(MENTOR)';
                const rehabText = rehabTextRaw.replace(/\n/g, '<br>');

                textBlock.innerHTML = `
                    <div style="margin-bottom: 5px; line-height: 1.2; text-align: center;">
                        <span class="hospital-name-span" style="font-weight: ${hospBold}; font-size: ${hospSize}px; white-space: nowrap;">${hospitalNameLine}</span><br>
                        <span class="subtitle-span" style="font-weight: ${subBold}; font-size: ${subSize}px; white-space: nowrap;">
                            ${rehabText}
                        </span><br>
                        <span style="font-weight: ${clinicBold}; font-size: ${clinicSize}px;">${clinicName}</span><br>
                        <span style="font-weight: ${addrBold}; font-size: ${addrSize}px;">${address}</span>
                    </div>
                `;
            }
        }

        // Update images to Base64
        const imgs = tempHeaderDiv.querySelectorAll('img');
        imgs.forEach(img => {
            if (img.alt === 'Left Logo') {
                if (leftLogoBase64) {
                    img.src = leftLogoBase64;
                } else {
                    img.style.display = 'none'; // Hide if logo failed to load
                }
            } else if (img.alt === 'Right Logo') {
                if (rightLogoBase64) {
                    img.src = rightLogoBase64;
                } else {
                    img.style.display = 'none'; // Hide if logo failed to load
                }
            }
            img.style.width = `${logoSize}px`;
            img.style.height = `${logoSize}px`;
        });

        const headerHTML = tempHeaderDiv.innerHTML;

        // Build the report sections
        const { reportContent, physicianSignature } = buildReportSections(data, findingsHtml);
        // Build the image column
        const imageColumnHTML = buildImageColumnHtml();

        // Watermark text
        const watermarkText = "CONFIDENTIAL";

        // *** FIX: Calculate explicit widths for PDF layout ***
        // This ensures the layout in the PDF matches the A4 size exactly, fixing image sizing issues.
        const a4WidthPx = 794; // Standard A4 width in pixels at 96 DPI
        const containerPadding = 30; // 15px * 2
        const columnGap = 15;
        const usableWidth = a4WidthPx - containerPadding - columnGap;
        const contentColWidth = Math.floor((usableWidth * 5) / 12);
        const imageColWidth = Math.floor((usableWidth * 7) / 12);

        // Populate the print-only div with the report content
        printDiv.innerHTML = `
            <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-45deg); font-size: 100px; font-weight: bold; color: rgba(128, 128, 128, 0.15); z-index: 0; white-space: nowrap; pointer-events: none;">${watermarkText}</div>
            <div style="position: relative; z-index: 1; width: 100%;">
                <div style="width: 100%;">${customHeaderHtml}${headerHTML}</div>
                <h2 style="text-align: center; font-size: 18px; margin: 0;">${reportTypeDisplay}</h2>
                <div class="print-layout-container" style="display: flex; gap: 15px; font-size: 12px; padding: 0 15px; margin-bottom: 10px; line-height: 1.3; height: 850px; overflow: hidden;">
                    <div class="print-content-panel" style="width: ${contentColWidth}px; flex: none; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between;">
                        ${reportContent}
                        ${physicianSignature}
                    </div>
                    <div class="print-image-panel" style="width: ${imageColWidth}px; flex: none; overflow: hidden;">
                        ${imageColumnHTML}
                    </div>
                </div>
            </div>
            `;

        // Determine colors based on current theme
        const isDarkMode = document.body.classList.contains('dark-mode');
        const themeStyles = isDarkMode ? 
            `--bg-color: #121212; --text-color: #e0e0e0; --border-color: #444; --image-bg: #2c2c2c;` : 
            `--bg-color: #ffffff; --text-color: #000000; --border-color: #eee; --image-bg: #f0f0f0;`;

        // *** KEY CHANGE: Force the printDiv to an A4 aspect ratio before capture ***
        // This makes the PDF layout match the browser's print layout more closely.
        // A4 width is 210mm. We'll use a fixed pixel width to simulate it.
        // FIX: Use 'position: fixed' and 'z-index: 9999' to prevent layout shifts on mobile during generation
        printDiv.style.cssText = `display: block; width: ${a4WidthPx}px; background-color: var(--bg-color); color: var(--text-color); position: fixed; top: 0; left: 0; z-index: 9999; overflow: hidden; ${themeStyles}`;

        // *** NEW: Adjust font size after rendering in the fixed-width div ***
        const hospitalNameSpanForPdf = printDiv.querySelector('.hospital-name-span');
        const subtitleSpanForPdf = printDiv.querySelector('.subtitle-span');
        const textBlockContainerForPdf = printDiv.querySelector('.header-text-block');
        adjustFontSizeToFit(hospitalNameSpanForPdf, textBlockContainerForPdf);
        adjustFontSizeToFit(subtitleSpanForPdf, textBlockContainerForPdf);

        // Use a short timeout to allow the browser to render the printDiv
        // before html2canvas tries to capture it. This prevents blank/stuck PDFs.
        return new Promise((resolve, reject) => {
            // Safety timeout: Stop spinner if too long, but DO NOT print.
            const safetyTimeout = setTimeout(() => {
                if (loadingSpinner && loadingSpinner.style.display !== 'none') {
                    console.warn("PDF generation timed out.");
                    showCustomAlert("PDF generation is taking too long. Please check if the file is open or try again.", "Timeout");
                    if (loadingSpinner) loadingSpinner.style.display = 'none';
                    printDiv.style.width = 'auto'; // Reset width
                    printDiv.style.display = 'none';
                    resolve();
                }
            }, 15000);

            setTimeout(() => {
                // Check if libraries are loaded
                if (typeof html2canvas === 'function' && typeof window.jspdf !== 'undefined') {                    
                    // We removed `useCORS: true` because all images (logo, signature, uploads)
                    // are either local or base64 data URIs. `useCORS` can cause issues with these.
                    // We also added better error logging.
                    html2canvas(printDiv, { 
                        scale: 2, // Reduced scale to prevent memory crashes/hangs
                        logging: true, // Enable logging for debugging
                        useCORS: false, // Explicitly false for local files
                        allowTaint: false // Ensure we don't taint the canvas
                    }).then(canvas => {
                        clearTimeout(safetyTimeout); // Clear timeout on success
                        let imgData;
                        try {
                            imgData = canvas.toDataURL('image/png');
                        } catch (e) {
                            console.warn("Canvas tainted, unable to generate PDF.", e);
                            showCustomAlert("Unable to generate PDF due to image security restrictions. Please use a local server (Live Server).", "Security Error");
                            if (loadingSpinner) loadingSpinner.style.display = 'none';
                            printDiv.style.display = 'none';
                            resolve();
                            return;
                        }

                        const { jsPDF } = window.jspdf;
                        const pdf = new jsPDF({
                            orientation: 'p',
                            unit: 'mm',
                            format: paperFormat.toLowerCase() // Use the selected paper size
                        });

                        const pdfWidth = pdf.internal.pageSize.getWidth();
                        const pdfHeight = pdf.internal.pageSize.getHeight();
                        const canvasAspectRatio = canvas.width / canvas.height;
                        const pdfAspectRatio = pdfWidth / pdfHeight;

                        let imgHeight = canvas.height * pdfWidth / canvas.width;
                        let heightLeft = imgHeight; 
                        let position = 0;

                        // Calculate total pages based on content height vs page height
                        const totalPages = Math.ceil(imgHeight / pdfHeight);

                        // Helper to add footer with page numbers
                        const addFooter = (pageNum) => {
                            const str = `Page ${pageNum} of ${totalPages}`;
                            pdf.setFontSize(9);
                            // Adjust footer color based on theme for better visibility
                            if (isDarkMode) {
                                pdf.setTextColor(200, 200, 200); // Light Grey for Dark Mode
                            } else {
                                pdf.setTextColor(80, 80, 80); // Dark Grey for Light Mode
                            }
                            pdf.text(str, pdfWidth / 2, pdfHeight - 10, { align: 'center' });
                        };

                        // Add the text content from the canvas
                        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
                        addFooter(1); // Add footer to the first page
                        heightLeft -= pdfHeight;

                        let pageCount = 1;
                        // Add more pages if the text content is very long
                        while (heightLeft > 0) {
                            position = heightLeft - imgHeight;
                            pdf.addPage(paperFormat.toLowerCase(), 'p');
                            pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
                            pageCount++;
                            addFooter(pageCount); // Add footer to subsequent pages
                            heightLeft -= pdfHeight;
                        }

                        // The images are now part of the canvas, so we can proceed directly.
                        return { pdf, pdfFilename };
                    }).then(({ pdf, pdfFilename }) => {
                         if (showPreview) {
                            // Use blob for better compatibility
                            const pdfDataUri = pdf.output('bloburl');
                            pdfPreviewFrame.src = pdfDataUri;
                            pdfPreviewModal.style.display = 'flex';

                            // FIX: Adjust modal layout to ensure buttons are visible
                            // We assume the first child is the content container (e.g., .modal-content)
                            const modalContent = pdfPreviewModal.firstElementChild;
                            if (modalContent) {
                                modalContent.style.display = 'flex';
                                modalContent.style.flexDirection = 'column';
                                modalContent.style.maxHeight = '90vh'; // Ensure it fits in viewport
                                modalContent.style.overflow = 'hidden'; // Prevent outer scroll
                            }
                            // Make iframe take available space but leave room for buttons
                            pdfPreviewFrame.style.flex = '1';
                            pdfPreviewFrame.style.height = 'auto';
                            pdfPreviewFrame.style.minHeight = '0'; // Important for flex containers

                            generatedPdfForSave = { pdf, pdfFilename }; // Store for the save button
                            if (loadingSpinner) loadingSpinner.style.display = 'none';
                            // printDiv.style.display = 'none'; // Keep it hidden
                        } else if (!isForEmail) { 
                            pdf.save(pdfFilename);
                            if (loadingSpinner) loadingSpinner.style.display = 'none';
                            // printDiv.style.display = 'none';
                        }
                        printDiv.style.display = 'none'; // Hide after processing
                        printDiv.style.width = 'auto'; // Reset width 
                        printDiv.innerHTML = ''; // Clean up the print content
                        printDiv.style.cssText = ''; // Fully reset styles
                        resolve({ pdf, pdfFilename }); // Resolve for email functionality
                    }).catch(err => {
                        clearTimeout(safetyTimeout); // Clear timeout on error
                        console.error("html2canvas error:", err);
                        // alert("An error occurred while generating the PDF. Please check the console (F12) for details.");
                        console.warn("PDF Generation Error");
                        if (loadingSpinner) loadingSpinner.style.display = 'none';
                        printDiv.style.display = 'none';
                        resolve(); // Resolve to prevent hanging
                        printDiv.style.width = 'auto'; // Reset width on error
                        printDiv.style.cssText = ''; // Fully reset styles
                        printDiv.innerHTML = ''; // Clean up the print content
                    });
                } else {
                    clearTimeout(safetyTimeout);
                    showCustomAlert("PDF libraries not loaded.", "Error");
                    setTimeout(() => {
                        printDiv.style.display = 'none';
                        if (loadingSpinner) loadingSpinner.style.display = 'none';
                        resolve();
                    }, 100);
                }
            }, 200);
        });
    }

    // IMPORTANT: Expose functions globally if they are called via HTML inline attributes (e.g., onclick="saveFile()")
    // We no longer need to expose functions to the window object because we are using addEventListener.
    // This is a good practice to avoid polluting the global namespace.
});
