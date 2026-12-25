/** A small star outline. In a `.starry` link it fills with coral from the middle, turns by one point and settles. */
export function Star() {
  const star = 'M12 3.5l2.6 5.27 5.82.85-4.21 4.1.99 5.79L12 16.77l-5.2 2.74.99-5.79-4.21-4.1 5.82-.85z';
  return (
    <svg className="star" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <g className="star-turn">
        <path d={star} />
        <path className="star-fill" d={star} />
      </g>
      <path className="star-spark" d="M12 -.6v1.4M21.6 5.4l1.3-.8M2.4 5.4l-1.3-.8" />
    </svg>
  );
}
