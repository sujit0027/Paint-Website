import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

// Lenis smooth scroll setup
const lenis = new Lenis({
  duration: 1.2,
  easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
  smooth: true,
});

// Lenis ko GSAP ticker se connect karo
gsap.ticker.add((time) => {
  lenis.raf(time * 1000);
});

gsap.ticker.lagSmoothing(0);

// ═══════════════════════════════════════════════════════════════════════════
// NAVBAR
// ═══════════════════════════════════════════════════════════════════════════
const navbar = document.getElementById('navbar');
const navToggle = document.getElementById('navToggle');
const navLinks = document.getElementById('navLinks');

// Scroll pe navbar style change
window.addEventListener('scroll', () => {
  if (window.scrollY > 100) {
    navbar.classList.add('scrolled');
  } else {
    navbar.classList.remove('scrolled');
  }
}, { passive: true });

// Mobile menu toggle
navToggle.addEventListener('click', () => {
  navToggle.classList.toggle('active');
  navLinks.classList.toggle('active');
});

// Nav links click pe mobile menu close
navLinks.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    navToggle.classList.remove('active');
    navLinks.classList.remove('active');
  });
});

// Smooth scroll for anchor links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function(e) {
    e.preventDefault();
    const target = document.querySelector(this.getAttribute('href'));
    if (target) {
      lenis.scrollTo(target, { offset: -80 });
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// HERO SLIDER (existing code as-is)
// ═══════════════════════════════════════════════════════════════════════════
const images = ['public/hr-projects/pr1.webp', 'public/hr-projects/pr2.webp', 'public/hr-projects/pr3.webp', 'public/hr-projects/pr4.webp', 'public/hr-projects/pr5.webp']

const dotWrapper = document.querySelector('.dots-wrapper');
images.forEach(i => {
  const span = document.createElement('span');
  span.className = `dot`;
  dotWrapper.appendChild(span)
})

const dots = document.querySelectorAll('.dot')
const isMobile = window.innerWidth <= 768;
 
if (isMobile) {
  // ── MOBILE: Lightweight CSS-based image slider ──────────────────────────
  const bgWrapper = document.querySelector('.bg-wrapper');
  bgWrapper.classList.add('mobile-slider');
 
  // Slide elements banao
  images.forEach((src, i) => {
    const slide = document.createElement('div');
    slide.className = 'mobile-slide' + (i === 0 ? ' active' : '');
    slide.style.backgroundImage = `url(${src})`;
    bgWrapper.appendChild(slide);
  });
 
  let currentSlide = 0;
  dots[0].classList.add('active');
 
  function goToSlide(index) {
    const slides = bgWrapper.querySelectorAll('.mobile-slide');
    slides[currentSlide].classList.remove('active');
    dots[currentSlide].classList.remove('active');
    currentSlide = index;
    slides[currentSlide].classList.add('active');
    dots[currentSlide].classList.add('active');
  }
 
  // Dot clicks
  dots.forEach((d, i) => {
    d.addEventListener('click', () => goToSlide(i));
  });
 
  // Auto slide
  setInterval(() => {
    goToSlide((currentSlide + 1) % images.length);
  }, 4000);
 
  // Touch swipe support
  let touchStartX = 0;
  bgWrapper.addEventListener('touchstart', e => {
    touchStartX = e.touches[0].clientX;
  }, { passive: true });
  bgWrapper.addEventListener('touchend', e => {
    const diff = touchStartX - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) {
      if (diff > 0) goToSlide((currentSlide + 1) % images.length);
      else goToSlide((currentSlide - 1 + images.length) % images.length);
    }
  }, { passive: true });
 
} else {
  // ── PC: DissolveSlider (WebGL) ───────────────────────────────────────────
  // Dynamic load hota hai, thoda wait karo
  function initDissolve() {
    if (typeof DissolveSlider === 'undefined') {
      setTimeout(initDissolve, 50);
      return;
    }
    const slider = new DissolveSlider({
    container: '.bg-wrapper',
    dpr: 1,
    maxFps: 24,
    images,
    autoSlider: true,
    slideInterval: 4000,
    slideDuration: 2.5,
    pauseOnHover: false,
    scrollBased: false,
    scrollSpeed: 2,
    edgeIntensity: 0.2,
    onSlideChange: (newIndex) => {
      if (dots) {
        dots.forEach(d => d.classList.remove('active'));
        dots[newIndex].classList.add('active');
      }
    }
  });
 
    dots.forEach((d, i) => {
      d.addEventListener('click', () => slider.goTo(i));
    });
  }
  initDissolve();
}

// Hero text animation
const heroText = document.querySelector('.hero-text');
if (heroText) {
  gsap.to(heroText, {
    opacity: 1,
    y: 0,
    duration: 1,
    delay: 0.5,
    ease: 'power3.out'
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// SHOWCASE OVERLAY (existing code as-is)
// ═══════════════════════════════════════════════════════════════════════════
const overlay = document.getElementById('overlay');
const overlayImg = document.getElementById('overlayImg');
const closeBtn = document.getElementById('closeBtn');

document.querySelectorAll('.img-div .overlay-circle').forEach(circle => {
  const imgDiv = circle.closest('.img-div');

  imgDiv.addEventListener('mousemove', (e) => {
    const rect = imgDiv.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    gsap.to(circle, {
      x: x - rect.width / 2,
      y: y - rect.height / 2,
      duration: 0.4,
      ease: 'power2.out',
      overwrite: true
    });
  });

  imgDiv.addEventListener('mouseleave', () => {
    gsap.to(circle, {
      x: 0,
      y: 0,
      duration: 0.5,
      ease: 'elastic.out(1, 0.5)'
    });
  });

  circle.addEventListener('click', () => {
    const img = imgDiv.querySelector('img');
    overlayImg.src = img.src.replace('w=500', 'w=1200');
    overlay.classList.add('active');
    closeBtn.classList.add('active');
    gsap.fromTo(overlayImg,
      { scale: 0.35, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(1.5)' }
    );
  });
});

function closeOverlay() {
  gsap.to(overlayImg, {
    scale: 0.4, opacity: 0, duration: 0.25, ease: 'power2.in',
    onComplete: () => {
      overlay.classList.remove('active');
      closeBtn.classList.remove('active');
    }
  });
}

closeBtn.addEventListener('click', closeOverlay);
overlay.addEventListener('click', e => { if (e.target === overlay) closeOverlay(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeOverlay(); });

// ═══════════════════════════════════════════════════════════════════════════
// SERVICE HOVER → IMAGE CHANGE
// ═══════════════════════════════════════════════════════════════════════════
const serviceCards = document.querySelectorAll('.card');
const serviceImages = document.querySelectorAll('.service-imgs img');

serviceCards.forEach((card, index) => {
  card.addEventListener('mouseenter', () => {
    // Remove active from all images
    serviceImages.forEach(img => img.classList.remove('active'));
    // Add active to corresponding image
    const targetImg = document.querySelector(`.ser-img-${index + 1}`);
    if (targetImg) {
      targetImg.classList.add('active');
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// CLIENT REVIEWS (existing code as-is)
// ═══════════════════════════════════════════════════════════════════════════
const reviews = [
  {
    img: 'public/hr-projects/pr5.webp',
    title: 'My Dream Bathroom',
    text: 'The team transformed our bathroom completely. The texture finish they used was beyond what we expected — smooth, elegant and exactly the shade we wanted. They finished 2 days ahead of schedule with zero mess left behind.',
    name: 'Samantha Jones',
    location: 'Andheri East, Mumbai'
  },
  {
    img: 'public/hr-projects/pr2.webp',
    title: 'Living Room Makeover',
    text: 'We hired DS Painting for a full living room renovation. The team was professional, punctual and extremely skilled. The accent wall they designed is now the highlight of our home. Highly recommended!',
    name: 'Rajesh Mehta',
    location: 'Bandra West, Mumbai'
  },
  {
    img: 'public/hr-projects/pr3.webp',
    title: 'Office Renovation',
    text: 'Our office needed a fresh look and DS Painting delivered exactly that. Clean lines, premium finish and great attention to detail. Our employees love the new environment. Will definitely hire again.',
    name: 'Priya Sharma',
    location: 'Powai, Mumbai'
  },
  {
    img: 'public/hr-projects/pr4.webp',
    title: 'Bedroom Transformation',
    text: 'I was skeptical about the textured wall concept but they showed me samples and the result is stunning. The warm tones they suggested perfectly match our furniture. A truly professional experience.',
    name: 'Arun Desai',
    location: 'Thane West, Mumbai'
  },
  {
    img: 'public/hr-projects/pr1.webp',
    title: 'Complete Home Repaint',
    text: 'Got the entire 3BHK repainted. The surface prep work they did before painting made the finish last-looking and premium. Color consultation was free and very helpful. Great value for money.',
    name: 'Neha Kulkarni',
    location: 'Chembur, Mumbai'
  }
];

let currentRev = 0;
let revAutoplay;

const revImg = document.getElementById('rev-img');
const revTitle = document.getElementById('rev-title');
const revText = document.getElementById('rev-text');
const revName = document.getElementById('rev-name');
const revLoc = document.getElementById('rev-loc');
const prevBtn = document.getElementById('cl-prev');
const nextBtn = document.getElementById('cl-next');

function setReview(index) {
  const r = reviews[index];
  revImg.src = r.img;
  revTitle.textContent = r.title;
  revText.textContent = r.text;
  revName.textContent = r.name;
  revLoc.textContent = r.location;
}

function goToReview(index, dir = 1) {
  const tl = gsap.timeline();
  const slideOut = dir === 1 ? -60 : 60;
  const slideIn = dir === 1 ? 60 : -60;

  tl.to([revImg, revTitle, revText, revName, revLoc], {
    opacity: 0,
    x: slideOut,
    duration: 0.35,
    ease: 'power2.in',
    stagger: 0.04
  })
    .call(() => setReview(index))
    .fromTo(
      [revImg, revTitle, revText, revName, revLoc],
      { opacity: 0, x: slideIn },
      { opacity: 1, x: 0, duration: 0.45, ease: 'power2.out', stagger: 0.06 }
    );
}

function startAutoplay() {
  revAutoplay = setInterval(() => {
    const next = (currentRev + 1) % reviews.length;
    goToReview(next, 1);
    currentRev = next;
  }, 4000);
}

function resetAutoplay() {
  clearInterval(revAutoplay);
  startAutoplay();
}

nextBtn.addEventListener('click', () => {
  if (currentRev < reviews.length - 1) {
    currentRev++;
    goToReview(currentRev, 1);
    resetAutoplay();
    nextBtn.classList.add('active');
    prevBtn.classList.remove('active');
  }
});

prevBtn.addEventListener('click', () => {
  if (currentRev > 0) {
    currentRev--;
    goToReview(currentRev, -1);
    resetAutoplay();
    nextBtn.classList.remove('active');
    prevBtn.classList.add('active');
  }
});

setReview(0);
startAutoplay();

// ═══════════════════════════════════════════════════════════════════════════
// CONTACT FORM
// ═══════════════════════════════════════════════════════════════════════════
const contactForm = document.getElementById('contactForm');
const submitBtn = document.querySelector('.submit-btn');

contactForm.addEventListener('submit', (e) => {
  e.preventDefault();

  const btnText = submitBtn.querySelector('.btn-text');
  const originalText = btnText.textContent;

  // Animate to sending state
  submitBtn.classList.add('sending');
  btnText.textContent = 'Sending...';

  // Simulate form submission (replace with actual API call)
  setTimeout(() => {
    submitBtn.classList.remove('sending');
    submitBtn.classList.add('sent');
    btnText.textContent = 'Request Sent!';

    // Reset after 3 seconds
    setTimeout(() => {
      submitBtn.classList.remove('sent');
      btnText.textContent = originalText;
      contactForm.reset();
    }, 3000);
  }, 1500);
});

// ═══════════════════════════════════════════════════════════════════════════
// SCROLLTRIGGER ENTRY ANIMATIONS
// ═══════════════════════════════════════════════════════════════════════════

// About Work Section
const aboutWorkTl = gsap.timeline({
  scrollTrigger: {
    trigger: '#about-work',
    start: 'top 80%',
    end: 'top 30%',
    toggleActions: 'play none none reverse'
  }
});

aboutWorkTl
  .from('.ab-w-left', {
    clipPath: 'inset(0 100% 0 0)',
    duration: 1,
    ease: 'power3.inOut'
  })
  .from('.ab-w-texts', {
    x: 100,
    opacity: 0,
    duration: 0.8,
    ease: 'power3.out'
  }, '-=0.5')
  .fromTo('.card', 
    { y: 50, opacity: 0 },
    { 
      y: 0, 
      opacity: 1, 
      duration: 0.6, 
      stagger: 0.1, 
      ease: 'power3.out',
      onComplete: () => {
        // Ensure all cards are fully visible and interactive
        gsap.set('.card', { clearProps: 'transform,opacity' });
      }
    }, 
    '-=0.3'
  );

// Showcase Section
const showcaseTl = gsap.timeline({
  scrollTrigger: {
    trigger: '#showcase',
    start: 'top 80%',
    toggleActions: 'play none none reverse'
  }
});

showcaseTl.from('.showcase-title', {
  y: 50,
  opacity: 0,
  duration: 0.8,
  ease: 'power3.out'
});

// Reviews Section
const reviewsTl = gsap.timeline({
  scrollTrigger: {
    trigger: '#client-reviews',
    start: 'top 80%',
    toggleActions: 'play none none reverse'
  }
});

reviewsTl
  .from('#client-reviews .title', {
    y: 40,
    opacity: 0,
    duration: 0.7,
    ease: 'power3.out'
  })
  .from('.left-img', {
    x: -60,
    opacity: 0,
    duration: 0.8,
    ease: 'power3.out'
  }, '-=0.4')
  .from('.right-content', {
    x: 60,
    opacity: 0,
    duration: 0.8,
    ease: 'power3.out'
  }, '-=0.6');

// Contact Section
const contactTl = gsap.timeline({
  scrollTrigger: {
    trigger: '#contact',
    start: 'top 80%',
    toggleActions: 'play none none reverse'
  }
});

contactTl
  .from('.contact-left', {
    x: -60,
    opacity: 0,
    duration: 0.8,
    ease: 'power3.out'
  })
  .from('.contact-right', {
    x: 60,
    opacity: 0,
    duration: 0.8,
    ease: 'power3.out'
  }, '-=0.5')
  .from('.form-group', {
    y: 30,
    opacity: 0,
    duration: 0.5,
    stagger: 0.08,
    ease: 'power3.out'
  }, '-=0.3');

// Footer
const footerTl = gsap.timeline({
  scrollTrigger: {
    trigger: '#footer',
    start: 'top 90%',
    toggleActions: 'play none none reverse'
  }
});

footerTl
  .from('.footer-brand', {
    y: 30,
    opacity: 0,
    duration: 0.6,
    ease: 'power3.out'
  })
  .from('.footer-links a', {
    y: 20,
    opacity: 0,
    duration: 0.4,
    stagger: 0.05,
    ease: 'power3.out'
  }, '-=0.3');

// ═══════════════════════════════════════════════════════════════════════════
// ABOUT ANIMATION (existing code as-is)
// ═══════════════════════════════════════════════════════════════════════════
function aboutAnimation(){
  const aboutTl = gsap.timeline({
    scrollTrigger: {
      trigger: '#about',
      start: 'top top',
      end: '+=300%',
      pin: '#about .container',
      scrub: 1.5,
    }
  })
  aboutTl.from('.ab-page-1', {
    scale: 0,
    opacity: 0.4
  })
  .from('.ab-mid img', {
    scale: 0
  })
  .from('.ab-title', {
    opacity: 0
  },'a')
  .from('.ab-lft', {
    opacity: 0
  },'a')
  .from('.ab-rght', {
    opacity: 0
  },'a')
  .to('.ab-page-2', {
    transform: 'translateY(0%)'
  })
  .to('.svg svg', {
    rotate: '360deg'
  },'b')
  .from('.ab-text', {
    opacity: 0.4
  },'b')
}
aboutAnimation();

// ═══════════════════════════════════════════════════════════════════════════
// MARQUEE SPEED CONTROL ON HOVER
// ═══════════════════════════════════════════════════════════════════════════
const track1 = document.getElementById('track1');
const track2 = document.getElementById('track2');
const inner1 = document.getElementById('inner1');
const inner2 = document.getElementById('inner2');

if (track1 && inner1) {
  track1.addEventListener('mouseenter', () => {
    inner1.style.animationDuration = '60s';
  });
  track1.addEventListener('mouseleave', () => {
    inner1.style.animationDuration = '22s';
  });
}

if (track2 && inner2) {
  track2.addEventListener('mouseenter', () => {
    inner2.style.animationDuration = '60s';
  });
  track2.addEventListener('mouseleave', () => {
    inner2.style.animationDuration = '22s';
  });
}