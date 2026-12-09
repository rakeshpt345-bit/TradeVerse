export default function Card({ children, className = '', hover = false }) {
  return (
    <div className={`tv-card rounded-xl ${hover ? 'tv-card-hover' : ''} ${className}`}>
      {children}
    </div>
  );
}
