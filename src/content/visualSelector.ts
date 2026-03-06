/**
 * VisualSelector - Allows users to select a point on the page by clicking.
 * Activates a crosshair cursor overlay with real-time coordinate tooltip.
 * Requirements: 5.1, 5.2, 5.3, 5.4
 */

export class VisualSelector {
  private overlay: HTMLDivElement | null = null;
  private tooltip: HTMLDivElement | null = null;
  private resolve: ((value: { x: number; y: number } | null) => void) | null = null;
  private boundMouseMove: ((e: MouseEvent) => void) | null = null;
  private boundClick: ((e: MouseEvent) => void) | null = null;
  private boundKeyDown: ((e: KeyboardEvent) => void) | null = null;

  /**
   * Activate selection mode with crosshair cursor and coordinate tooltip.
   * Resolves with {x, y} on click, or null if cancelled via Escape.
   */
  activate(): Promise<{ x: number; y: number } | null> {
    // Clean up any existing selection mode
    this.deactivate();

    return new Promise<{ x: number; y: number } | null>((resolve) => {
      this.resolve = resolve;

      // Create full-screen overlay
      this.overlay = document.createElement('div');
      this.overlay.style.position = 'fixed';
      this.overlay.style.top = '0';
      this.overlay.style.left = '0';
      this.overlay.style.width = '100%';
      this.overlay.style.height = '100%';
      this.overlay.style.cursor = 'crosshair';
      this.overlay.style.zIndex = '999999';
      this.overlay.style.backgroundColor = 'transparent';

      // Create coordinate tooltip
      this.tooltip = document.createElement('div');
      this.tooltip.style.position = 'fixed';
      this.tooltip.style.padding = '4px 8px';
      this.tooltip.style.backgroundColor = 'rgba(0, 0, 0, 0.75)';
      this.tooltip.style.color = '#fff';
      this.tooltip.style.fontSize = '12px';
      this.tooltip.style.borderRadius = '4px';
      this.tooltip.style.pointerEvents = 'none';
      this.tooltip.style.zIndex = '1000000';
      this.tooltip.style.display = 'none';
      this.tooltip.textContent = '0, 0';

      document.body.appendChild(this.overlay);
      document.body.appendChild(this.tooltip);

      // Track mouse movement for real-time coordinate display
      this.boundMouseMove = (e: MouseEvent) => {
        if (this.tooltip) {
          this.tooltip.style.display = 'block';
          this.tooltip.style.left = `${e.clientX + 12}px`;
          this.tooltip.style.top = `${e.clientY + 12}px`;
          this.tooltip.textContent = `${e.clientX}, ${e.clientY}`;
        }
      };

      // Capture click coordinates
      this.boundClick = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const coords = { x: e.clientX, y: e.clientY };
        this.cleanup();
        this.resolve = null;
        resolve(coords);
      };

      // Handle Escape key to cancel
      this.boundKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.cleanup();
          this.resolve = null;
          resolve(null);
        }
      };

      this.overlay.addEventListener('mousemove', this.boundMouseMove);
      this.overlay.addEventListener('click', this.boundClick);
      document.addEventListener('keydown', this.boundKeyDown);
    });
  }

  /**
   * Deactivate selection mode, removing overlay and event listeners.
   */
  deactivate(): void {
    if (this.resolve) {
      this.resolve(null);
      this.resolve = null;
    }
    this.cleanup();
  }

  private cleanup(): void {
    if (this.overlay && this.boundMouseMove) {
      this.overlay.removeEventListener('mousemove', this.boundMouseMove);
    }
    if (this.overlay && this.boundClick) {
      this.overlay.removeEventListener('click', this.boundClick);
    }
    if (this.boundKeyDown) {
      document.removeEventListener('keydown', this.boundKeyDown);
    }

    this.overlay?.parentNode?.removeChild(this.overlay);
    this.tooltip?.parentNode?.removeChild(this.tooltip);

    this.overlay = null;
    this.tooltip = null;
    this.boundMouseMove = null;
    this.boundClick = null;
    this.boundKeyDown = null;
  }
}
