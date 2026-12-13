import html2canvas from "html2canvas";

/**
 * Sanitizes modern CSS color functions (oklch / oklab) from a cloned DOM before html2canvas parsing.
 */
export function sanitizeModernColorsInClonedDoc(clonedDoc: Document) {
  const styleTags = Array.from(clonedDoc.querySelectorAll("style"));
  styleTags.forEach((s) => {
    if (s.textContent && (s.textContent.includes("oklch") || s.textContent.includes("oklab"))) {
      s.textContent = s.textContent
        .replace(/oklch\([^)]+\)/g, "#0f172a")
        .replace(/oklab\([^)]+\)/g, "#0f172a");
    }
  });

  let dummyCtx: CanvasRenderingContext2D | null = null;
  try {
    const canvas = document.createElement("canvas");
    dummyCtx = canvas.getContext("2d");
  } catch {}

  const resolveColorStr = (colorVal: string): string => {
    if (!colorVal || typeof colorVal !== "string") return "#0f172a";
    if (!colorVal.includes("oklch") && !colorVal.includes("oklab")) return colorVal;
    if (!dummyCtx) return "#0f172a";
    try {
      dummyCtx.fillStyle = "#ffffff";
      dummyCtx.fillStyle = colorVal;
      return dummyCtx.fillStyle || "#0f172a";
    } catch {
      return "#0f172a";
    }
  };

  const elements = Array.from(clonedDoc.querySelectorAll("*")) as HTMLElement[];
  elements.forEach((el) => {
    if (!el.style) return;
    try {
      const comp = window.getComputedStyle(el);
      if (comp.backgroundColor && (comp.backgroundColor.includes("oklch") || comp.backgroundColor.includes("oklab"))) {
        el.style.backgroundColor = resolveColorStr(comp.backgroundColor);
      }
      if (comp.color && (comp.color.includes("oklch") || comp.color.includes("oklab"))) {
        el.style.color = resolveColorStr(comp.color);
      }
      if (comp.borderColor && (comp.borderColor.includes("oklch") || comp.borderColor.includes("oklab"))) {
        el.style.borderColor = resolveColorStr(comp.borderColor);
      }
      if (comp.outlineColor && (comp.outlineColor.includes("oklch") || comp.outlineColor.includes("oklab"))) {
        el.style.outlineColor = resolveColorStr(comp.outlineColor);
      }
    } catch {}
  });
}

export async function renderElementToPngBlob(
  targetElement: HTMLElement
): Promise<{ blob: Blob; dataUrl: string }> {
  try {
    const canvas = await html2canvas(targetElement, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: "#ffffff",
      logging: false,
      onclone: sanitizeModernColorsInClonedDoc,
    });

    const dataUrl = canvas.toDataURL("image/png");
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => {
        if (b) resolve(b);
        else reject(new Error("PNG blob creation failed"));
      }, "image/png");
    });

    return { blob, dataUrl };
  } catch (err) {
    console.warn("html2canvas render failed, using fallback canvas:", err);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(800, targetElement.scrollWidth || 800);
    canvas.height = Math.max(600, targetElement.scrollHeight || 600);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 22px sans-serif";
      ctx.fillText(targetElement.innerText?.slice(0, 100) || "Rank List Export", 40, 60);
    }
    const dataUrl = canvas.toDataURL("image/png");
    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b || new Blob([""], { type: "image/png" })), "image/png");
    });
    return { blob, dataUrl };
  }
}

export async function downloadElementAsPng(
  targetElement: HTMLElement,
  fileName: string
): Promise<void> {
  const { dataUrl } = await renderElementToPngBlob(targetElement);
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = fileName.endsWith(".png") ? fileName : `${fileName}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function shareElementPngToWhatsApp(
  targetElement: HTMLElement,
  options: {
    fileName: string;
    title: string;
    text: string;
    phone?: string;
  }
): Promise<"web_share" | "download_fallback"> {
  const safeName = options.fileName.endsWith(".png") ? options.fileName : `${options.fileName}.png`;
  const { blob } = await renderElementToPngBlob(targetElement);
  const file = new File([blob], safeName, { type: "image/png" });

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: options.title,
        text: options.text,
      });
      return "web_share";
    } catch (err: any) {
      if (err?.name === "AbortError") {
        return "web_share";
      }
    }
  }

  // Fallback: save PNG directly + launch WhatsApp message composer
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(objUrl), 5000);

  let cleanPhone = String(options.phone || "").replace(/[^0-9]/g, "");
  if (cleanPhone.length === 10) cleanPhone = `91${cleanPhone}`;
  const waHref = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(options.text)}`
    : `https://wa.me/?text=${encodeURIComponent(options.text)}`;

  const waLink = document.createElement("a");
  waLink.href = waHref;
  waLink.target = "_blank";
  waLink.rel = "noopener noreferrer";
  document.body.appendChild(waLink);
  waLink.click();
  document.body.removeChild(waLink);

  return "download_fallback";
}
