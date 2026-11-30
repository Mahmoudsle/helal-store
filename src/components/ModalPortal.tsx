import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface ModalPortalProps {
  children: React.ReactNode;
  isOpen?: boolean;
  onClose?: () => void;
  zIndexClass?: string;
}

/**
 * ModalPortal:
 * Renders modal content directly at document.body level using React Portal.
 * Solves stacking context issues, parent overflow clipping, and mobile nav overlap.
 * Enforces highest z-index scale (z-[9999]) and locks body scrolling while open.
 */
export const ModalPortal: React.FC<ModalPortalProps> = ({
  children,
  isOpen = true,
  onClose,
  zIndexClass = 'z-[9999]',
}) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (!isOpen) return;

    // Save previous body styles
    const originalOverflow = document.body.style.overflow;
    const originalTouchAction = document.body.style.touchAction;

    // Prevent background scrolling while modal is open
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';

    // Handle Escape key
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.touchAction = originalTouchAction;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!mounted || !isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-2 sm:p-4 overflow-y-auto bg-slate-950/85 backdrop-blur-xs select-auto`}
      style={{
        WebkitOverflowScrolling: 'touch',
      }}
      onClick={(e) => {
        // If clicking directly on the overlay backdrop, trigger onClose
        if (e.target === e.currentTarget && onClose) {
          onClose();
        }
      }}
    >
      {/* Click stopPropagation ensures clicks inside the dialog never accidentally trigger backdrop close */}
      <div
        className="w-full flex items-center justify-center min-w-0"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
};

export default ModalPortal;
