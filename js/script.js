
// AFFICHER L'ANNÉE AUTOMATIQUEMENT

document.getElementById('year').textContent = new Date().getFullYear();


// MENU MOBILE ITSLONI LABS

const menuToggle = document.getElementById('menuToggle');
const mainNav = document.getElementById('mainNav');

if (menuToggle && mainNav) {

    menuToggle.addEventListener('click', () => {
        const isOpen = mainNav.classList.toggle('is-open');

        menuToggle.textContent = isOpen ? '✕' : '☰';
        menuToggle.setAttribute('aria-expanded', isOpen);
        menuToggle.setAttribute(
            'aria-label',
            isOpen ? 'Fermer le menu' : 'Ouvrir le menu'
        );
    });

    // Fermer le menu après un clic sur un lien

    mainNav.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => {
            mainNav.classList.remove('is-open');
            menuToggle.textContent = '☰';
            menuToggle.setAttribute('aria-expanded', 'false');
            menuToggle.setAttribute('aria-label', 'Ouvrir le menu');
        });
    });

}


// ANIMATIONS AU DEFILEMENT

const revealElements = document.querySelectorAll(
    '.card, .step, .feature-panel, .cta, .hero-grid > div'
);

// Ajouter la classe d'animation
revealElements.forEach(element => {
    element.classList.add('reveal');
});

// Détecter les éléments visibles à l'écran
const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observer.unobserve(entry.target);
        }
    });
}, {
    threshold: 0.15
});

// Observer les éléments
revealElements.forEach(element => {
    revealObserver.observe(element);
});
