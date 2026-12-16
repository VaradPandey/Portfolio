# DevHut Custom Hooks & Animation Setup

This directory is reserved for custom React hooks, including animation lifecycles:

## Animation Architecture Guidelines

1. **Scoped GSAP Lifecycles**:
   - Use `@gsap/react`'s `useGSAP()` hook for all component-scoped animations to ensure safe cleanup on unmount.
   - Example:
     ```jsx
     useGSAP(() => {
       gsap.to(elementRef.current, { ... });
     }, { scope: containerRef, dependencies: [...] });
     ```

2. **ScrollTrigger Registration**:
   - Register ScrollTrigger once on the client (`gsap.registerPlugin(ScrollTrigger)`).
   - Ensure triggers update smoothly alongside Lenis.

3. **Lenis + GSAP ScrollTrigger Coordination**:
   - Use Lenis's `on('scroll', ScrollTrigger.update)` to keep scroll triggers in sync.
   - Bind `gsap.ticker.add((time) => lenis.raf(time * 1000))` and set `gsap.ticker.lagSmoothing(0)` to prevent conflicting requestAnimationFrame loops.

4. **Reduced Motion**:
   - Check `window.matchMedia('(prefers-reduced-motion: reduce)')`.
   - Ensure all animations can be completely bypassed or flattened without breaking page layout.

5. **Animation Optionality**:
   - The application must render all content statically and accessibly first; animations enhance the experience progressively.
