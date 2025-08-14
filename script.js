// Global variables
let currentForm = 'signup';
let otpSent = false;
let activePopup = null;
let popupCount = 0;
let animationCount = 0;
let clickCount = 0;
// Backend config and auth state
// Prefer same-origin; if opened via file://, fall back to localhost:4000.
// You can override by setting localStorage.FIXZEN_API_BASE
(() => {
    const storedBase = localStorage.getItem('FIXZEN_API_BASE');
    const isFileOrigin = !window.location.origin || window.location.origin === 'null' || window.location.protocol === 'file:';
    const defaultBase = isFileOrigin ? 'http://localhost:4000' : '';
    window.API_BASE = storedBase !== null ? storedBase : defaultBase;
})();
let authToken = localStorage.getItem('fixzen_token') || null;
let lastSignupEmail = null;

// DOM elements
const modalOverlay = document.getElementById('modal-overlay');
const modalTitle = document.getElementById('modal-title');
const signupForm = document.getElementById('signup-form');
const loginForm = document.getElementById('login-form');
const otpForm = document.getElementById('otp-form');
const toggleText = document.getElementById('toggle-text');
const hamburger = document.querySelector('.hamburger');
const navMenu = document.querySelector('.nav-menu');

// Create popup overlay
const popupOverlay = document.createElement('div');
popupOverlay.className = 'popup-overlay';
document.body.appendChild(popupOverlay);

// Simple JSON helpers
async function apiPost(path, body) {
    const res = await fetch(`${API_BASE}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {}) },
        body: JSON.stringify(body || {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Request failed');
    return data;
}

async function apiGet(path) {
    const res = await fetch(`${API_BASE}${path}`, {
        headers: { ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {}) }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Request failed');
    return data;
}

// Modal functions
function openModal(type) {
    currentForm = type;
    modalOverlay.style.display = 'flex';
    
    if (type === 'login') {
        showLoginForm();
    } else {
        showSignupForm();
    }
}

// Enhanced Popup functions with more animations
function createPopup(title, content, actions = [], type = 'default') {
    // Create popup element
    const popup = document.createElement('div');
    popup.className = `popup ${type}-popup`;
    
    // Create header
    const header = document.createElement('div');
    header.className = 'popup-header';
    
    const titleEl = document.createElement('h3');
    titleEl.className = 'popup-title';
    titleEl.textContent = title;
    
    const closeBtn = document.createElement('button');
    closeBtn.className = 'popup-close';
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', () => closePopup(popup));
    
    header.appendChild(titleEl);
    header.appendChild(closeBtn);
    
    // Create content
    const contentEl = document.createElement('div');
    contentEl.className = 'popup-content';
    contentEl.innerHTML = content;
    
    // Create actions
    const actionsEl = document.createElement('div');
    actionsEl.className = 'popup-actions';
    
    actions.forEach(action => {
        const btn = document.createElement('button');
        btn.className = `btn ${action.class || 'btn-primary'}`;
        btn.textContent = action.text;
        btn.addEventListener('click', action.handler);
        actionsEl.appendChild(btn);
    });
    
    // Assemble popup
    popup.appendChild(header);
    popup.appendChild(contentEl);
    popup.appendChild(actionsEl);
    
    return popup;
}

function showPopup(popup) {
    // Close any active popup
    if (activePopup) {
        closePopup(activePopup);
    }
    
    // Add popup to DOM
    document.body.appendChild(popup);
    activePopup = popup;
    
    // Show overlay and popup with animation
    setTimeout(() => {
        popupOverlay.classList.add('active');
        popup.classList.add('active');
    }, 10);
    
    // Add event listener to close popup when clicking overlay
    popupOverlay.addEventListener('click', () => closePopup(popup));
    
    // Add popup counter
    popupCount++;
    
    // Show achievement notification for multiple popups
    if (popupCount === 3) {
        setTimeout(() => {
            showNotification('🎉 Interactive Explorer! You\'ve opened 3 popups!', 'success');
        }, 1000);
    }
    
    // Add confetti effect for special popups
    if (popupCount % 5 === 0) {
        createConfetti();
    }
    
    // Add special effects for milestone popups
    if (popupCount % 10 === 0) {
        createFireworks();
    }
}

function closePopup(popup) {
    popup.classList.remove('active');
    popupOverlay.classList.remove('active');
    
    // Remove popup after animation completes
    setTimeout(() => {
        if (popup.parentNode) {
            popup.parentNode.removeChild(popup);
        }
        activePopup = null;
    }, 400);
}

// Confetti animation
function createConfetti() {
    const confettiContainer = document.createElement('div');
    confettiContainer.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 9999;
    `;
    document.body.appendChild(confettiContainer);
    
    for (let i = 0; i < 50; i++) {
        const confetti = document.createElement('div');
        confetti.style.cssText = `
            position: absolute;
            width: 10px;
            height: 10px;
            background: ${['#25D366', '#128C7E', '#DCF8C6', '#075E54'][Math.floor(Math.random() * 4)]};
            left: ${Math.random() * 100}%;
            top: -10px;
            animation: confettiFall ${Math.random() * 3 + 2}s linear forwards;
            border-radius: 50%;
        `;
        confettiContainer.appendChild(confetti);
    }
    
    setTimeout(() => {
        document.body.removeChild(confettiContainer);
    }, 5000);
}

// Fireworks animation
function createFireworks() {
    const fireworksContainer = document.createElement('div');
    fireworksContainer.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 9998;
    `;
    document.body.appendChild(fireworksContainer);
    
    for (let i = 0; i < 3; i++) {
        setTimeout(() => {
            createFirework(fireworksContainer, Math.random() * window.innerWidth, Math.random() * window.innerHeight / 2);
        }, i * 500);
    }
    
    setTimeout(() => {
        document.body.removeChild(fireworksContainer);
    }, 4000);
}

function createFirework(container, x, y) {
    const firework = document.createElement('div');
    firework.style.cssText = `
        position: absolute;
        left: ${x}px;
        top: ${y}px;
        width: 4px;
        height: 4px;
        background: #25D366;
        border-radius: 50%;
        animation: fireworkExplode 1s ease-out forwards;
    `;
    container.appendChild(firework);
    
    // Create explosion particles
    setTimeout(() => {
        for (let i = 0; i < 20; i++) {
            const particle = document.createElement('div');
            particle.style.cssText = `
                position: absolute;
                left: ${x}px;
                top: ${y}px;
                width: 3px;
                height: 3px;
                background: ${['#25D366', '#128C7E', '#DCF8C6', '#075E54'][Math.floor(Math.random() * 4)]};
                border-radius: 50%;
                animation: particleExplode 1s ease-out forwards;
                transform: rotate(${Math.random() * 360}deg);
            `;
            container.appendChild(particle);
        }
    }, 100);
}

// Add confetti and fireworks CSS animations
const confettiStyle = document.createElement('style');
confettiStyle.textContent = `
    @keyframes confettiFall {
        to {
            transform: translateY(100vh) rotate(360deg);
            opacity: 0;
        }
    }
    
    @keyframes fireworkExplode {
        0% {
            transform: scale(1);
            opacity: 1;
        }
        50% {
            transform: scale(1.5);
            opacity: 0.8;
        }
        100% {
            transform: scale(0);
            opacity: 0;
        }
    }
    
    @keyframes particleExplode {
        0% {
            transform: translateX(0) translateY(0) scale(1);
            opacity: 1;
        }
        100% {
            transform: translateX(${Math.random() * 200 - 100}px) translateY(${Math.random() * 200 - 100}px) scale(0);
            opacity: 0;
        }
    }
`;
document.head.appendChild(confettiStyle);

// Interactive feature popups with enhanced animations
function showInteractiveFeature(title, description, icon) {
    const content = `
        <div style="text-align: center; margin-bottom: 1.5rem;">
            <i class="${icon}" style="font-size: 3rem; color: #25D366; margin-bottom: 1rem; display: block; animation: iconBounce 1s ease-in-out infinite alternate;"></i>
            <p style="font-size: 1.1rem; line-height: 1.6;">${description}</p>
        </div>
    `;
    
    const popup = createPopup(title, content, [
        {
            text: 'Learn More',
            class: 'btn-primary',
            handler: () => {
                showNotification('Redirecting to detailed information...', 'info');
                setTimeout(() => closePopup(popup), 1000);
            }
        },
        {
            text: 'Close',
            class: 'btn-secondary',
            handler: () => closePopup(popup)
        }
    ], 'interactive');
    
    showPopup(popup);
}

// Add icon bounce animation
const iconBounceStyle = document.createElement('style');
iconBounceStyle.textContent = `
    @keyframes iconBounce {
        from { transform: scale(1); }
        to { transform: scale(1.1); }
    }
`;
document.head.appendChild(iconBounceStyle);

// Interactive stats functionality with enhanced effects
function makeStatsInteractive() {
    const statItems = document.querySelectorAll('.hero-stats .stat-item');
    
    statItems.forEach((stat, index) => {
        stat.addEventListener('click', function() {
            const number = this.querySelector('.stat-number').textContent;
            const label = this.querySelector('.stat-label').textContent;
            
            // Add click effect
            this.style.transform = 'scale(0.95)';
            setTimeout(() => {
                this.style.transform = '';
            }, 150);
            
            const content = `
                <div style="text-align: center;">
                    <h4 style="color: #25D366; margin-bottom: 1rem;">${label}</h4>
                    <p style="font-size: 2rem; font-weight: 700; color: #25D366; margin-bottom: 1rem; animation: numberPulse 2s ease-in-out infinite;">${number}</p>
                    <p>This impressive statistic represents our commitment to excellence in crack healing technology.</p>
                </div>
            `;
            
            const popup = createPopup(`${label} Details`, content, [
                {
                    text: 'Amazing!',
                    class: 'btn-primary',
                    handler: () => {
                        showNotification('🚀 Thanks for exploring our stats!', 'success');
                        closePopup(popup);
                    }
                }
            ], 'stats');
            
            showPopup(popup);
        });
    });
}

// Add number pulse animation
const numberPulseStyle = document.createElement('style');
numberPulseStyle.textContent = `
    @keyframes numberPulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.1); }
    }
`;
document.head.appendChild(numberPulseStyle);

// Floating cards removed - but keeping other interactive features

// Interactive feature popups with enhanced animations
function showInteractiveFeature(title, description, icon) {
    const content = `
        <div style="text-align: center; margin-bottom: 1.5rem;">
            <i class="${icon}" style="font-size: 3rem; color: #25D366; margin-bottom: 1rem; display: block; animation: iconBounce 1s ease-in-out infinite alternate;"></i>
            <p style="font-size: 1.1rem; line-height: 1.6;">${description}</p>
        </div>
    `;
    
    const popup = createPopup(title, content, [
        {
            text: 'Learn More',
            class: 'btn-primary',
            handler: () => {
                showNotification('Redirecting to detailed information...', 'info');
                setTimeout(() => closePopup(popup), 1000);
            }
        },
        {
            text: 'Close',
            class: 'btn-secondary',
            handler: () => closePopup(popup)
        }
    ], 'interactive');
    
    showPopup(popup);
}

// Interactive welcome sequence with enhanced animations
function startInteractiveWelcome() {
    setTimeout(() => {
        const welcomePopup = createPopup(
            '🎉 Welcome to FixZen!',
            `<div style="text-align: center;">
                <p style="font-size: 1.1rem; margin-bottom: 1rem;">Discover our revolutionary crack healing technology!</p>
                <p>Click around to explore interactive features and learn more about our innovative solutions.</p>
                <div style="margin-top: 1rem; font-size: 0.9rem; color: #25D366;">
                    ✨ Interactive elements await you!
                </div>
            </div>`,
            [
                {
                    text: 'Start Exploring',
                    class: 'btn-primary',
                    handler: () => {
                        showNotification('🌟 Great! Start clicking around to discover features!', 'success');
                        closePopup(welcomePopup);
                    }
                }
            ],
            'welcome'
        );
        
        showPopup(welcomePopup);
    }, 2000);
}

// Interactive scroll animations with enhanced effects
function addScrollInteractions() {
    const observerOptions = {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    };
    
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.opacity = '1';
                entry.target.style.transform = 'translateY(0)';
                
                // Add interactive popup for feature cards
                if (entry.target.classList.contains('feature-card')) {
                    setTimeout(() => {
                        entry.target.style.cursor = 'pointer';
                        entry.target.addEventListener('click', function() {
                            const title = this.querySelector('h3').textContent;
                            const description = this.querySelector('p').textContent;
                            const icon = this.querySelector('.feature-icon i').className;
                            
                            // Add click animation
                            this.style.transform = 'scale(0.98)';
                            setTimeout(() => {
                                this.style.transform = '';
                            }, 200);
                            
                            showInteractiveFeature(title, description, icon);
                        });
                    }, 600);
                }
            }
        });
    }, observerOptions);
    
    // Observe elements for scroll animations
    document.querySelectorAll('.feature-card, .about-content, .stat-item').forEach(el => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(30px)';
        el.style.transition = 'all 0.6s ease';
        observer.observe(el);
    });
}

// Interactive button effects with enhanced animations
function addButtonInteractions() {
    const buttons = document.querySelectorAll('.btn');
    
    buttons.forEach(button => {
        button.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-3px) scale(1.05)';
        });
        
        button.addEventListener('mouseleave', function() {
            this.style.transform = 'translateY(0) scale(1)';
        });
        
        button.addEventListener('click', function() {
            // Add click ripple effect
            const ripple = document.createElement('span');
            ripple.style.cssText = `
                position: absolute;
                border-radius: 50%;
                background: rgba(37, 211, 102, 0.3);
                transform: scale(0);
                animation: ripple 0.6s linear;
                pointer-events: none;
            `;
            
            const rect = this.getBoundingClientRect();
            const size = Math.max(rect.width, rect.height);
            const x = event.clientX - rect.left - size / 2;
            const y = event.clientY - rect.top - size / 2;
            
            ripple.style.width = ripple.style.height = size + 'px';
            ripple.style.left = x + 'px';
            ripple.style.top = y + 'px';
            
            this.appendChild(ripple);
            
            setTimeout(() => {
                ripple.remove();
            }, 600);
            
            // Add click sound effect (visual feedback)
            animationCount++;
            clickCount++;
            
            if (animationCount % 3 === 0) {
                showNotification('💫 Nice click! Keep exploring!', 'info');
            }
            
            // Special effects for milestone clicks
            if (clickCount % 20 === 0) {
                createFireworks();
                showNotification('🎆 Click Master! You\'ve clicked 20 times!', 'success');
            }
        });
    });
}

// Add CSS for ripple effect
const rippleStyle = document.createElement('style');
rippleStyle.textContent = `
    @keyframes ripple {
        to {
            transform: scale(4);
            opacity: 0;
        }
    }
`;
document.head.appendChild(rippleStyle);

// Enhanced notification system with more animations
function showNotification(message, type = 'info') {
    // Remove existing notifications
    const existingNotifications = document.querySelectorAll('.notification');
    existingNotifications.forEach(notification => notification.remove());
    
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;
    
    // Add to page
    document.body.appendChild(notification);
    
    // Remove after 4 seconds
    setTimeout(() => {
        notification.style.animation = 'slideOutRight 0.4s ease';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 400);
    }, 4000);
}

// Interactive achievement system with enhanced features
function checkAchievements() {
    const achievements = [
        { id: 'first_click', condition: () => popupCount >= 1, message: '🎯 First Click! You\'re getting interactive!' },
        { id: 'explorer', condition: () => popupCount >= 5, message: '🏆 Explorer! You\'ve opened 5 popups!' },
        { id: 'master', condition: () => popupCount >= 10, message: '👑 Master Explorer! You\'ve opened 10 popups!' },
        { id: 'animation_lover', condition: () => animationCount >= 10, message: '✨ Animation Lover! You love clicking things!' },
        { id: 'popup_master', condition: () => popupCount >= 15, message: '🌟 Popup Master! You\'ve opened 15 popups!' },
        { id: 'click_master', condition: () => clickCount >= 50, message: '🔥 Click Master! You\'ve clicked 50 times!' },
        { id: 'firework_lover', condition: () => clickCount >= 100, message: '🎆 Firework Lover! You\'ve triggered 100 clicks!' }
    ];
    
    achievements.forEach(achievement => {
        if (achievement.condition() && !localStorage.getItem(achievement.id)) {
            localStorage.setItem(achievement.id, 'true');
            setTimeout(() => {
                showNotification(achievement.message, 'success');
                createConfetti();
                if (achievement.id.includes('firework')) {
                    createFireworks();
                }
            }, 500);
        }
    });
}

function closeModal() {
    modalOverlay.style.display = 'none';
    resetForms();
}

function showSignupForm() {
    modalTitle.textContent = 'Sign Up';
    signupForm.style.display = 'flex';
    loginForm.style.display = 'none';
    otpForm.style.display = 'none';
    toggleText.innerHTML = 'Already have an account? <a href="#" onclick="toggleForm()">Login</a>';
}

function showLoginForm() {
    modalTitle.textContent = 'Login';
    loginForm.style.display = 'flex';
    signupForm.style.display = 'none';
    otpForm.style.display = 'none';
    toggleText.innerHTML = 'Don\'t have an account? <a href="#" onclick="toggleForm()">Sign Up</a>';
}

function showOTPForm() {
    modalTitle.textContent = 'Verify OTP';
    otpForm.style.display = 'flex';
    signupForm.style.display = 'none';
    loginForm.style.display = 'none';
    toggleText.innerHTML = 'Didn\'t receive OTP? <a href="#" onclick="resendOTP()">Resend</a>';
    setupOTPInputs();
}

function toggleForm() {
    if (currentForm === 'signup') {
        currentForm = 'login';
        showLoginForm();
    } else {
        currentForm = 'signup';
        showSignupForm();
    }
}

function resetForms() {
    // Reset all form inputs
    const inputs = document.querySelectorAll('input');
    inputs.forEach(input => input.value = '');
    
    // Reset form states
    otpSent = false;
    currentForm = 'signup';
    showSignupForm();
}

// OTP Input functionality
function setupOTPInputs() {
    const otpInputs = document.querySelectorAll('.otp-input');
    
    otpInputs.forEach((input, index) => {
        input.addEventListener('input', function(e) {
            const value = e.target.value;
            
            // Only allow numbers
            if (!/^\d*$/.test(value)) {
                e.target.value = '';
                return;
            }
            
            // Move to next input if current is filled
            if (value && index < otpInputs.length - 1) {
                otpInputs[index + 1].focus();
            }
        });
        
        input.addEventListener('keydown', function(e) {
            // Move to previous input on backspace if current is empty
            if (e.key === 'Backspace' && !e.target.value && index > 0) {
                otpInputs[index - 1].focus();
            }
        });
        
        input.addEventListener('paste', function(e) {
            e.preventDefault();
            const pastedData = e.clipboardData.getData('text').slice(0, 6);
            
            if (/^\d{6}$/.test(pastedData)) {
                otpInputs.forEach((input, i) => {
                    input.value = pastedData[i] || '';
                });
            }
        });
    });
}

// Form submission handlers
document.getElementById('signup-form').addEventListener('submit', function(e) {
    e.preventDefault();

    const name = document.getElementById('signup-name').value;
    const email = document.getElementById('signup-email').value;
    const contact = document.getElementById('signup-contact').value;
    const password = document.getElementById('signup-password').value;
    const confirmPassword = document.getElementById('signup-confirm-password').value;

    if (!name || !email || !contact || !password || !confirmPassword) {
        showNotification('Please fill in all fields', 'error');
        return;
    }
    if (password !== confirmPassword) {
        showNotification('Passwords do not match', 'error');
        return;
    }
    if (password.length < 6) {
        showNotification('Password must be at least 6 characters long', 'error');
        return;
    }

    apiPost('/api/auth/signup', { name, email, contact, password })
        .then(() => {
            lastSignupEmail = email;
            showNotification('OTP sent to your email!', 'success');
            otpSent = true;
            showOTPForm();
        })
        .catch(err => {
            showNotification(err.message || 'Signup failed', 'error');
        });
});

document.getElementById('otp-form').addEventListener('submit', function(e) {
    e.preventDefault();

    const otpInputs = document.querySelectorAll('.otp-input');
    const otp = Array.from(otpInputs).map(input => input.value).join('');
    if (otp.length !== 6) {
        showNotification('Please enter a valid 6-digit OTP', 'error');
        return;
    }
    const email = lastSignupEmail || document.getElementById('signup-email').value;
    if (!email) {
        showNotification('Missing signup email', 'error');
        return;
    }
    apiPost('/api/auth/verify-otp', { email, otp })
        .then(() => {
            showNotification('Account created successfully!', 'success');
            setTimeout(() => { closeModal(); }, 1200);
        })
        .catch(err => showNotification(err.message || 'Verification failed', 'error'));
});

document.getElementById('login-form').addEventListener('submit', function(e) {
    e.preventDefault();

    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    if (!email || !password) {
        showNotification('Please fill in all fields', 'error');
        return;
    }
    apiPost('/api/auth/login', { email, password })
        .then(data => {
            authToken = data.token;
            localStorage.setItem('fixzen_token', data.token);
            showNotification('Login successful!', 'success');
            setTimeout(() => { closeModal(); }, 1200);
        })
        .catch(err => showNotification(err.message || 'Login failed', 'error'));
});

function resendOTP() {
    const email = lastSignupEmail || document.getElementById('signup-email').value;
    if (!email) { showNotification('Enter your email first', 'error'); return; }
    apiPost('/api/auth/resend-otp', { email })
        .then(() => showNotification('OTP resent to your email!', 'success'))
        .catch(err => showNotification(err.message || 'Failed to resend OTP', 'error'));
}

// Scroll to features function
function scrollToFeatures() {
    const featuresSection = document.querySelector('.features');
    featuresSection.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
    });
}

// Mobile menu toggle
hamburger.addEventListener('click', function() {
    navMenu.classList.toggle('active');
    
    // Animate hamburger
    const spans = hamburger.querySelectorAll('span');
    spans.forEach((span, index) => {
        if (navMenu.classList.contains('active')) {
            if (index === 0) span.style.transform = 'rotate(45deg) translate(5px, 5px)';
            if (index === 1) span.style.opacity = '0';
            if (index === 2) span.style.transform = 'rotate(-45deg) translate(7px, -6px)';
        } else {
            span.style.transform = 'none';
            span.style.opacity = '1';
        }
    });
});

// Close mobile menu when clicking on a link
document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', () => {
        navMenu.classList.remove('active');
        const spans = hamburger.querySelectorAll('span');
        spans.forEach(span => {
            span.style.transform = 'none';
            span.style.opacity = '1';
        });
    });
});

// Smooth scrolling for navigation links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
            target.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    });
});

// Navbar background on scroll (update to use WhatsApp green theme)
window.addEventListener('scroll', function() {
    const navbar = document.querySelector('.navbar');
    if (window.scrollY > 50) {
        navbar.style.background = 'rgba(37, 211, 102, 0.8)';
        navbar.style.boxShadow = '0 2px 20px rgba(37, 211, 102, 0.3)';
    } else {
        navbar.style.background = 'rgba(37, 211, 102, 0.9)';
        navbar.style.boxShadow = '0 8px 32px 0 rgba(37, 211, 102, 0.4)';
    }
});

// Navbar fade-in animation on page load (ensure always visible)
window.addEventListener('DOMContentLoaded', function() {
    const navbar = document.querySelector('.navbar');
    if (navbar) {
        navbar.style.opacity = '1';
        navbar.style.transition = 'opacity 0.7s cubic-bezier(.4,2,.6,1)';
    }
});

// Close modal when clicking outside
window.addEventListener('click', function(e) {
    if (e.target === modalOverlay) {
        closeModal();
    }
});

// Close modal with Escape key
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && modalOverlay.style.display === 'flex') {
        closeModal();
    }
});

// Add CSS animations for notifications
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOutRight {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(100%);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);

// Image Popup Modal logic
function showImagePopup() {
    document.getElementById('image-popup').classList.add('active');
}
function closeImagePopup() {
    document.getElementById('image-popup').classList.remove('active');
}

// Navigate Crack Detection card to dedicated page
document.addEventListener('DOMContentLoaded', function() {
    const cdCard = document.getElementById('crackDetectionCard');
    if (cdCard) {
        cdCard.addEventListener('click', function() {
            window.location.href = 'crack-detection.html';
        });
        cdCard.addEventListener('mouseover', function() {
            cdCard.style.boxShadow = '0 8px 32px rgba(37,211,102,0.3)';
            cdCard.style.transform = 'translateY(-2px) scale(1.03)';
        });
        cdCard.addEventListener('mouseout', function() {
            cdCard.style.boxShadow = '';
            cdCard.style.transform = '';
        });
    }
    const healingCard = document.getElementById('healingProcessCard');
    if (healingCard) {
        healingCard.addEventListener('click', function() {
            window.location.href = 'healing-analytics.html';
        });
        healingCard.addEventListener('mouseover', function() {
            healingCard.style.boxShadow = '0 8px 32px rgba(37,211,102,0.3)';
            healingCard.style.transform = 'translateY(-2px) scale(1.03)';
        });
        healingCard.addEventListener('mouseout', function() {
            healingCard.style.boxShadow = '';
            healingCard.style.transform = '';
        });
    }
});

// Smart Search Functionality
let searchData = [
    { title: 'Liquid Healing Technology', icon: 'fas fa-tint', section: 'features' },
    { title: 'Crack Detection System', icon: 'fas fa-search', section: 'features' },
    { title: 'Healing Process', icon: 'fas fa-heartbeat', section: 'features' },
    { title: 'About FixZen', icon: 'fas fa-info-circle', section: 'about' },
    { title: 'Contact Us', icon: 'fas fa-envelope', section: 'footer' },
    { title: 'Success Rate Statistics', icon: 'fas fa-chart-bar', section: 'stats' },
    { title: 'Performance Analytics', icon: 'fas fa-tachometer-alt', section: 'dashboard' },
    { title: 'Progress Tracking', icon: 'fas fa-chart-line', section: 'progress' },
    { title: 'Smart Notifications', icon: 'fas fa-bell', section: 'notifications' }
];

function initializeSearch() {
    const searchInput = document.getElementById('smartSearch');
    const suggestionsContainer = document.getElementById('searchSuggestions');
    
    if (!searchInput || !suggestionsContainer) return;
    
    searchInput.addEventListener('input', function(e) {
        const query = e.target.value.toLowerCase().trim();
        
        if (query.length < 2) {
            suggestionsContainer.style.display = 'none';
            return;
        }
        
        const filteredResults = searchData.filter(item => 
            item.title.toLowerCase().includes(query)
        );
        
        if (filteredResults.length > 0) {
            displaySearchSuggestions(filteredResults, suggestionsContainer);
            suggestionsContainer.style.display = 'block';
        } else {
            suggestionsContainer.style.display = 'none';
        }
    });
    
    // Hide suggestions when clicking outside
    document.addEventListener('click', function(e) {
        if (!searchInput.contains(e.target) && !suggestionsContainer.contains(e.target)) {
            suggestionsContainer.style.display = 'none';
        }
    });
}

function displaySearchSuggestions(results, container) {
    container.innerHTML = '';
    results.forEach(result => {
        const suggestion = document.createElement('div');
        suggestion.className = 'search-suggestion';
        suggestion.innerHTML = `<i class="${result.icon}"></i>${result.title}`;
        suggestion.addEventListener('click', () => handleSearchSelection(result));
        container.appendChild(suggestion);
    });
}

function handleSearchSelection(result) {
    const suggestionsContainer = document.getElementById('searchSuggestions');
    const searchInput = document.getElementById('smartSearch');
    
    suggestionsContainer.style.display = 'none';
    searchInput.value = result.title;
    
    // Navigate to relevant section or show modal
    switch(result.section) {
        case 'features':
            scrollToFeatures();
            break;
        case 'about':
            document.querySelector('#about').scrollIntoView({ behavior: 'smooth' });
            break;
        case 'progress':
            showProgressTracker();
            break;
        case 'dashboard':
            showPerformanceDash();
            break;
        case 'notifications':
            toggleNotifications();
            break;
        default:
            showNotification(`Navigating to ${result.title}`, 'info');
    }
}

// Quick Actions Panel
function toggleQuickActions() {
    const panel = document.getElementById('quickActions');
    panel.classList.toggle('active');
}

function showProgressTracker() {
    const modal = document.getElementById('progressModal');
    modal.style.display = 'flex';
    setTimeout(() => animateProgressRings(), 300);
}

function closeProgressModal() {
    const modal = document.getElementById('progressModal');
    modal.style.display = 'none';
}

function animateProgressRings() {
    const progressCircles = document.querySelectorAll('.progress-circle');
    progressCircles.forEach(circle => {
        const progress = parseInt(circle.dataset.progress);
        const progressRing = circle.querySelector('.progress-ring-fill');
        const circumference = 2 * Math.PI * 35; // radius = 35
        const offset = circumference - (progress / 100) * circumference;
        
        setTimeout(() => {
            progressRing.style.strokeDashoffset = offset;
        }, 100);
    });
}

function showPerformanceDash() {
    const modal = document.getElementById('performanceModal');
    modal.style.display = 'flex';
    
    // Animate performance cards
    setTimeout(() => {
        const cards = document.querySelectorAll('.perf-card');
        cards.forEach((card, index) => {
            setTimeout(() => {
                card.style.transform = 'translateY(-5px)';
                card.style.opacity = '1';
            }, index * 100);
        });
    }, 200);
}

function closePerformanceModal() {
    const modal = document.getElementById('performanceModal');
    modal.style.display = 'none';
}

// Smart Notifications
let notificationPanelOpen = false;

function toggleNotifications() {
    const panel = document.getElementById('notificationPanel');
    notificationPanelOpen = !notificationPanelOpen;
    
    if (notificationPanelOpen) {
        panel.classList.add('active');
        // Simulate real-time updates
        setTimeout(() => addNewNotification(), 2000);
    } else {
        panel.classList.remove('active');
    }
}

function closeNotificationPanel() {
    const panel = document.getElementById('notificationPanel');
    panel.classList.remove('active');
    notificationPanelOpen = false;
}

function addNewNotification() {
    if (!notificationPanelOpen) return;
    
    const notificationList = document.querySelector('.notification-list');
    const newNotification = document.createElement('div');
    newNotification.className = 'notification-item priority-medium';
    newNotification.innerHTML = `
        <i class="fas fa-check-circle"></i>
        <div class="notification-content">
            <strong>New Healing Complete</strong>
            <p>Crack C-145 has been successfully healed</p>
            <span class="notification-time">Just now</span>
        </div>
    `;
    
    // Add with animation
    newNotification.style.opacity = '0';
    newNotification.style.transform = 'translateX(20px)';
    notificationList.insertBefore(newNotification, notificationList.firstChild);
    
    setTimeout(() => {
        newNotification.style.transition = 'all 0.3s ease';
        newNotification.style.opacity = '1';
        newNotification.style.transform = 'translateX(0)';
    }, 100);
    
    // Show notification badge
    showNotification('New healing activity detected!', 'success');
}

// Keyboard Shortcuts
function initializeKeyboardShortcuts() {
    document.addEventListener('keydown', function(e) {
        // Only trigger if not typing in input fields
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        
        // Ctrl/Cmd + K for search
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
            e.preventDefault();
            document.getElementById('smartSearch').focus();
        }
        
        // Ctrl/Cmd + P for progress tracker
        if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
            e.preventDefault();
            showProgressTracker();
        }
        
        // Ctrl/Cmd + D for dashboard
        if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
            e.preventDefault();
            showPerformanceDash();
        }
        
        // Ctrl/Cmd + N for notifications
        if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
            e.preventDefault();
            toggleNotifications();
        }
        
        // Escape to close modals
        if (e.key === 'Escape') {
            closeProgressModal();
            closePerformanceModal();
            closeNotificationPanel();
        }
    });
}

// Offline Support and Caching
function initializeOfflineSupport() {
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function() {
            // Create a simple service worker for caching
            const swCode = `
                const CACHE_NAME = 'fixzen-v1';
                const urlsToCache = [
                    '/',
                    '/styles.css',
                    '/script.js',
                    '/logo.jpg'
                ];
                
                self.addEventListener('install', function(event) {
                    event.waitUntil(
                        caches.open(CACHE_NAME)
                            .then(function(cache) {
                                return cache.addAll(urlsToCache);
                            })
                    );
                });
                
                self.addEventListener('fetch', function(event) {
                    event.respondWith(
                        caches.match(event.request)
                            .then(function(response) {
                                if (response) {
                                    return response;
                                }
                                return fetch(event.request);
                            }
                        )
                    );
                });
            `;
            
            const blob = new Blob([swCode], { type: 'application/javascript' });
            const swUrl = URL.createObjectURL(blob);
            
            navigator.serviceWorker.register(swUrl)
                .then(function(registration) {
                    console.log('ServiceWorker registration successful');
                })
                .catch(function(err) {
                    console.log('ServiceWorker registration failed');
                });
        });
    }
    
    // Online/Offline status
    window.addEventListener('online', function() {
        showNotification('Connection restored!', 'success');
    });
    
    window.addEventListener('offline', function() {
        showNotification('Working offline - some features may be limited', 'info');
    });
}

// Performance Monitoring
function initializePerformanceMonitoring() {
    // Monitor page load performance
    window.addEventListener('load', function() {
        setTimeout(() => {
            const perfData = performance.getEntriesByType('navigation')[0];
            const loadTime = perfData.loadEventEnd - perfData.fetchStart;
            
            if (loadTime > 3000) {
                console.warn('Page load time is slow:', loadTime + 'ms');
            }
        }, 0);
    });
    
    // Monitor memory usage (if available)
    if ('memory' in performance) {
        setInterval(() => {
            const memInfo = performance.memory;
            if (memInfo.usedJSHeapSize > 50000000) { // 50MB
                console.warn('High memory usage detected');
            }
        }, 30000);
    }
}

// Initialize all new features when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    // Initialize existing features
    makeStatsInteractive();
    startInteractiveWelcome();
    addScrollInteractions();
    addButtonInteractions();
    
    // Initialize new features
    initializeSearch();
    initializeKeyboardShortcuts();
    initializeOfflineSupport();
    initializePerformanceMonitoring();
    
    // Show keyboard shortcuts notification
    setTimeout(() => {
        showNotification('💡 Tip: Use Ctrl+K to search, Ctrl+P for progress, Ctrl+D for dashboard!', 'info');
    }, 5000);
});








