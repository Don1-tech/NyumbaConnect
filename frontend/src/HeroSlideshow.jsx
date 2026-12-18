import React, { useEffect, useState } from 'react';
import neighborhood from '../assets/images/image_20261213_213341.jpg';
import livingRoom from '../assets/images/hero-living-room.jpg';
import contemporaryHome from '../assets/images/hero-contemporary-home.jpg';
import modernVilla from '../assets/images/hero-modern-villa.jpg';

const SLIDES = [
  { src: contemporaryHome, position: 'center 52%' },
  { src: livingRoom, position: 'center 55%' },
  { src: modernVilla, position: 'center 54%' },
  { src: neighborhood, position: 'center 52%' }
];

export default function HeroSlideshow() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [loadedSlides, setLoadedSlides] = useState(() => new Set());
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const nextIndex = (activeIndex + 1) % SLIDES.length;

  function markLoaded(index) {
    setLoadedSlides((loaded) => {
      if (loaded.has(index)) return loaded;
      const next = new Set(loaded);
      next.add(index);
      return next;
    });
  }

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = (event) => setReducedMotion(event.matches);
    preference.addEventListener?.('change', updatePreference);
    return () => preference.removeEventListener?.('change', updatePreference);
  }, []);

  useEffect(() => {
    let active = true;
    const preloader = new window.Image();
    preloader.onload = () => {
      if (active) markLoaded(nextIndex);
    };
    preloader.src = SLIDES[nextIndex].src;
    return () => {
      active = false;
    };
  }, [nextIndex]);

  useEffect(() => {
    if (reducedMotion || !loadedSlides.has(activeIndex) || !loadedSlides.has(nextIndex)) return undefined;
    const timer = window.setTimeout(() => setActiveIndex(nextIndex), 6000);
    return () => window.clearTimeout(timer);
  }, [activeIndex, loadedSlides, nextIndex, reducedMotion]);

  return (
    <div className="hero-slideshow" aria-hidden="true">
      {SLIDES.map((slide, index) => (
        <img
          key={slide.src}
          className={`hero-slideshow-image${index === activeIndex ? ' is-active' : ''}`}
          src={slide.src}
          alt=""
          loading={index === activeIndex || index === nextIndex ? 'eager' : 'lazy'}
          fetchpriority={index === activeIndex ? 'high' : 'auto'}
          style={{ objectPosition: slide.position }}
          onLoad={() => markLoaded(index)}
        />
      ))}
    </div>
  );
}
