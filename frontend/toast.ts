type ToastType = "success" | "error" | "info";

type ToastOptions = {
  type?: ToastType;
  duration?: number;
};

let toastContainer: HTMLDivElement | null = null;

function ensureContainer(): HTMLDivElement {
  if (toastContainer) {
    return toastContainer;
  }

  const container = document.createElement("div");
  container.className = "toast-container";
  container.setAttribute("aria-live", "polite");
  container.setAttribute("aria-atomic", "true");
  document.body.appendChild(container);
  toastContainer = container;
  return container;
}

export function showToast(message: string, options: ToastOptions = {}): void {
  const { type = "info", duration = 3000 } = options;
  const container = ensureContainer();
  const toast = document.createElement("div");
  toast.className = `toast toast--${type}`;
  toast.textContent = message;

  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.add("toast--visible");
  });

  window.setTimeout(() => {
    toast.classList.remove("toast--visible");
    window.setTimeout(() => {
      toast.remove();
    }, 220);
  }, duration);
}

export function showErrorToast(message: string): void {
  showToast(message, { type: "error" });
}

export function showSuccessToast(message: string): void {
  showToast(message, { type: "success" });
}
