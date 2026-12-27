/* ==========================================================================
   FITZONE — Contact Enquiry Form, Online Registration Modal & Plan Selection
   ========================================================================== */

(function () {
  'use strict';

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHONE_REGEX = /^[+]?[\d\s().-]{7,20}$/;

  function isValidPhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    return PHONE_REGEX.test(phone) && digits.length >= 7 && digits.length <= 15;
  }

  function showFeedback(el, type, htmlMessage) {
    if (!el) return;
    el.className = `form-feedback is-visible is-${type}`;
    el.innerHTML = htmlMessage;
  }

  function clearFieldErrors(form) {
    form.querySelectorAll('.field-error').forEach((el) => {
      el.textContent = '';
    });
    form.querySelectorAll('.is-invalid').forEach((el) => {
      el.classList.remove('is-invalid');
    });
  }

  function setFieldError(form, fieldId, message) {
    const input = form.querySelector(`#${fieldId}`);
    const err = form.querySelector(`[data-error-for="${fieldId}"]`);
    if (input) input.classList.add('is-invalid');
    if (err) err.textContent = message;
  }

  function selectPlanInEnquiry(planName) {
    const select = document.getElementById('contact-plan');
    const banner = document.getElementById('selected-plan-banner');
    const bannerName = document.getElementById('selected-plan-name');
    if (select) select.value = planName;
    if (banner && bannerName) {
      bannerName.textContent = planName;
      banner.classList.add('is-visible');
    }
    const contactSection = document.getElementById('contact');
    if (contactSection) {
      contactSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setTimeout(() => document.getElementById('contact-name')?.focus({ preventScroll: true }), 450);
  }

  function openRegistrationModal(planName = 'Quarterly Membership') {
    const modal = document.getElementById('registration-modal');
    const planSelect = document.getElementById('reg-plan');
    const feedback = document.getElementById('reg-feedback');
    if (planSelect && planName) planSelect.value = planName;
    if (feedback) feedback.className = 'form-feedback';
    if (modal) window.FITZONE_MODALS.openModal(modal);
  }

  async function initContactAndRegistration() {
    const service = window.FITZONE_ENQUIRY_SERVICE;
    const statusPill = document.getElementById('backend-status-pill');
    const regStatusPill = document.getElementById('reg-backend-status-pill');
    const enquiryForm = document.getElementById('enquiry-form');
    const enquiryFeedback = document.getElementById('enquiry-feedback');
    const clearPlanBtn = document.getElementById('clear-selected-plan');
    const regForm = document.getElementById('registration-form');
    const regFeedback = document.getElementById('reg-feedback');

    // Probe backend status once so users honestly see Live Storage vs Demo Preview
    if (service) {
      const online = await service.checkBackendHealth(true);
      [statusPill, regStatusPill].forEach((pill) => {
        if (!pill) return;
        pill.classList.toggle('is-online', online);
        pill.textContent = online ? 'Live Storage Connected' : 'Demo Preview Mode';
      });
    }

    // Bind clear plan button
    clearPlanBtn?.addEventListener('click', () => {
      const banner = document.getElementById('selected-plan-banner');
      if (banner) banner.classList.remove('is-visible');
      const select = document.getElementById('contact-plan');
      if (select) select.value = '';
    });

    // Global triggers to open online registration modal
    document.querySelectorAll('[data-open-registration]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openRegistrationModal(btn.dataset.plan || 'Quarterly Membership');
      });
    });

    // Contact Enquiry Form Submission
    if (enquiryForm) {
      enquiryForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearFieldErrors(enquiryForm);
        enquiryFeedback.className = 'form-feedback';

        const fullName = enquiryForm.fullName.value.trim();
        const phone = enquiryForm.phone.value.trim();
        const email = enquiryForm.email.value.trim();
        const membershipPlan = enquiryForm.membershipPlan.value;
        const fitnessGoal = enquiryForm.fitnessGoal.value;
        const message = enquiryForm.message.value.trim();
        const consent = enquiryForm.consent.checked;
        const website = enquiryForm.website.value;

        let valid = true;
        if (fullName.length < 2) {
          setFieldError(enquiryForm, 'contact-name', 'Please enter your full name.');
          valid = false;
        }
        if (!isValidPhone(phone)) {
          setFieldError(enquiryForm, 'contact-phone', 'Please enter a valid phone number.');
          valid = false;
        }
        if (!EMAIL_REGEX.test(email)) {
          setFieldError(enquiryForm, 'contact-email', 'Please enter a valid email address.');
          valid = false;
        }
        if (!membershipPlan) {
          setFieldError(enquiryForm, 'contact-plan', 'Please select a membership plan.');
          valid = false;
        }
        if (!consent) {
          setFieldError(enquiryForm, 'contact-consent', 'Please confirm consent to be contacted.');
          valid = false;
        }

        if (!valid) {
          showFeedback(enquiryFeedback, 'error', 'Please review the highlighted fields and try again.');
          return;
        }

        const submitBtn = document.getElementById('enquiry-submit-btn');
        const originalHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Processing...';

        try {
          const result = await service.submitEnquiry({
            fullName,
            phone,
            email,
            membershipPlan,
            fitnessGoal,
            message,
            consent,
            website,
            sourceContext: 'contact-form'
          });

          if (result.delivered) {
            showFeedback(
              enquiryFeedback,
              'success',
              `<strong>Enquiry Stored (${result.referenceCode})</strong><br>${result.message}`
            );
            enquiryForm.reset();
            document.getElementById('selected-plan-banner')?.classList.remove('is-visible');
          } else {
            showFeedback(
              enquiryFeedback,
              'demo',
              `<strong>Demo Confirmation (Not Delivered)</strong><br>${result.message}`
            );
          }
        } catch (err) {
          if (err.fields) {
            Object.entries(err.fields).forEach(([key, msg]) => {
              const map = {
                fullName: 'contact-name',
                phone: 'contact-phone',
                email: 'contact-email',
                membershipPlan: 'contact-plan',
                consent: 'contact-consent'
              };
              if (map[key]) setFieldError(enquiryForm, map[key], msg);
            });
          }
          showFeedback(enquiryFeedback, 'error', err.message || 'Unable to submit enquiry right now.');
        } finally {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalHtml;
        }
      });
    }

    // Online Membership Registration Form
    if (regForm) {
      regForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearFieldErrors(regForm);
        regFeedback.className = 'form-feedback';

        const fullName = regForm.fullName.value.trim();
        const phone = regForm.phone.value.trim();
        const email = regForm.email.value.trim();
        const membershipPlan = regForm.membershipPlan.value;
        const fitnessGoal = regForm.fitnessGoal.value;
        const preferredStartDate = regForm.preferredStartDate.value;
        const emergencyContact = regForm.emergencyContact.value.trim();
        const medicalNote = regForm.medicalNote.value.trim();
        const consent = regForm.consent.checked;
        const website = regForm.website.value;

        let valid = true;
        if (fullName.length < 2) {
          setFieldError(regForm, 'reg-name', 'Please enter your full name.');
          valid = false;
        }
        if (!isValidPhone(phone)) {
          setFieldError(regForm, 'reg-phone', 'Please enter a valid phone number.');
          valid = false;
        }
        if (!EMAIL_REGEX.test(email)) {
          setFieldError(regForm, 'reg-email', 'Please enter a valid email address.');
          valid = false;
        }
        if (!membershipPlan) {
          setFieldError(regForm, 'reg-plan', 'Please select a membership plan.');
          valid = false;
        }
        if (emergencyContact && !isValidPhone(emergencyContact)) {
          setFieldError(regForm, 'reg-emergency', 'Please enter a valid emergency contact phone.');
          valid = false;
        }
        if (!consent) {
          setFieldError(regForm, 'reg-consent', 'Please confirm registration consent.');
          valid = false;
        }

        if (!valid) {
          showFeedback(regFeedback, 'error', 'Please fix the highlighted fields to complete registration.');
          return;
        }

        const submitBtn = document.getElementById('reg-submit-btn');
        const originalHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span> Registering...';

        try {
          const result = await service.submitRegistration({
            fullName,
            phone,
            email,
            membershipPlan,
            fitnessGoal,
            preferredStartDate,
            emergencyContact,
            medicalNote,
            consent,
            website
          });

          if (result.delivered) {
            showFeedback(
              regFeedback,
              'success',
              `<strong>Registration Saved • ID: ${result.registrationCode}</strong><br>${result.message} An administrator can view and activate this record in the <a href="/admin" style="color:var(--color-accent);text-decoration:underline;">Admin Portal</a>.`
            );
            regForm.reset();
          } else {
            showFeedback(
              regFeedback,
              'demo',
              `<strong>Demo Mode (Not Stored)</strong><br>${result.message}`
            );
          }
        } catch (err) {
          if (err.fields) {
            Object.entries(err.fields).forEach(([key, msg]) => {
              const map = {
                fullName: 'reg-name',
                phone: 'reg-phone',
                email: 'reg-email',
                membershipPlan: 'reg-plan',
                preferredStartDate: 'reg-start',
                emergencyContact: 'reg-emergency',
                consent: 'reg-consent'
              };
              if (map[key]) setFieldError(regForm, map[key], msg);
            });
          }
          showFeedback(regFeedback, 'error', err.message || 'Unable to store registration right now.');
        } finally {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalHtml;
        }
      });
    }
  }

  window.FITZONE_CONTACT = {
    selectPlanInEnquiry,
    openRegistrationModal,
    init: initContactAndRegistration
  };
})();
