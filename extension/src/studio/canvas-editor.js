/**
 * BugSnap Local — Non-Destructive Vector Canvas Annotation Engine
 *
 * Supports:
 * - Arrow, Rectangle Box, Numbered Step Badges (1, 2, 3...), Text Callout, Freehand Pen
 * - Pixelate / Blur Redaction (Pro) — pixelates sensitive PII directly on native image pixels
 * - Crop — non-destructive crop with Reset Crop option
 * - Undo / Redo history stack
 * - Native resolution PNG export (Data URL & Blob for clipboard copy)
 */

export class BugCanvasEditor {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{
   *   onChange?: (state: { annotations: Array<object>, cropRect: object | null }) => void,
   *   onRequestText?: (x: number, y: number) => Promise<string | null>,
   * }} [callbacks]
   */
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;

    this.image = null;
    this.annotations = [];
    this.redoStack = [];
    this.cropRect = null; // { x, y, w, h } in native image coordinates

    this.tool = 'arrow'; // 'arrow' | 'rect' | 'step' | 'text' | 'pen' | 'blur' | 'crop'
    this.color = '#ef4444';
    this.strokeWidth = 4;

    this.isDrawing = false;
    this.activeDraft = null;

    this._bindEvents();
  }

  /**
   * Loads a screenshot data URL and existing annotations/crop state.
   */
  async load(dataUrl, annotations = [], cropRect = null) {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('Failed to load captured screenshot'));
      img.src = dataUrl;
    });
    this.image = img;
    this.annotations = Array.isArray(annotations) ? structuredClone(annotations) : [];
    this.cropRect = cropRect ? { ...cropRect } : null;
    this.redoStack = [];
    this._syncCanvasSize();
    this.render();
  }

  setTool(tool) {
    this.tool = tool;
    this.canvas.dataset.tool = tool;
  }

  setColor(color) {
    this.color = color;
  }

  setStrokeWidth(width) {
    this.strokeWidth = width;
  }

  undo() {
    if (this.annotations.length === 0) return false;
    this.redoStack.push(this.annotations.pop());
    this.render();
    this._emitChange();
    return true;
  }

  redo() {
    if (this.redoStack.length === 0) return false;
    this.annotations.push(this.redoStack.pop());
    this.render();
    this._emitChange();
    return true;
  }

  clearAnnotations() {
    if (this.annotations.length === 0) return;
    this.annotations = [];
    this.redoStack = [];
    this.render();
    this._emitChange();
  }

  resetCrop() {
    if (!this.cropRect) return;
    this.cropRect = null;
    this._syncCanvasSize();
    this.render();
    this._emitChange();
  }

  _nextStepNumber() {
    let max = 0;
    for (const a of this.annotations) {
      if (a.type === 'step' && typeof a.number === 'number' && a.number > max) {
        max = a.number;
      }
    }
    return max + 1;
  }

  _getViewBox() {
    if (!this.image) return { x: 0, y: 0, w: 1, h: 1 };
    if (this.cropRect) return this.cropRect;
    return { x: 0, y: 0, w: this.image.naturalWidth, h: this.image.naturalHeight };
  }

  _syncCanvasSize() {
    const box = this._getViewBox();
    this.canvas.width = Math.max(1, Math.round(box.w));
    this.canvas.height = Math.max(1, Math.round(box.h));
  }

  _clientToImagePoint(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const box = this._getViewBox();
    const scaleX = box.w / Math.max(1, rect.width);
    const scaleY = box.h / Math.max(1, rect.height);
    return {
      x: box.x + (clientX - rect.left) * scaleX,
      y: box.y + (clientY - rect.top) * scaleY,
    };
  }

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
  }

  async _onPointerDown(e) {
    if (!this.image || e.button !== 0) return;
    const pt = this._clientToImagePoint(e.clientX, e.clientY);

    if (this.tool === 'step') {
      const num = this._nextStepNumber();
      this.annotations.push({
        type: 'step',
        x: pt.x,
        y: pt.y,
        number: num,
        color: this.color,
        size: Math.max(16, this.strokeWidth * 4.5),
      });
      this.redoStack = [];
      this.render();
      this._emitChange();
      return;
    }

    if (this.tool === 'text') {
      const label = this.callbacks.onRequestText
        ? await this.callbacks.onRequestText(pt.x, pt.y)
        : null;
      if (label && label.trim()) {
        this.annotations.push({
          type: 'text',
          x: pt.x,
          y: pt.y,
          text: label.trim().slice(0, 120),
          color: this.color,
          fontSize: Math.max(18, this.strokeWidth * 4.5),
        });
        this.redoStack = [];
        this.render();
        this._emitChange();
      }
      return;
    }

    this.isDrawing = true;
    this.canvas.setPointerCapture?.(e.pointerId);

    if (this.tool === 'pen') {
      this.activeDraft = {
        type: 'pen',
        points: [pt],
        color: this.color,
        strokeWidth: this.strokeWidth,
      };
    } else if (this.tool === 'crop') {
      this.activeDraft = {
        type: 'crop',
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
      };
    } else {
      this.activeDraft = {
        type: this.tool,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
        color: this.color,
        strokeWidth: this.strokeWidth,
      };
    }
    this.render();
  }

  _onPointerMove(e) {
    if (!this.isDrawing || !this.activeDraft) return;
    const pt = this._clientToImagePoint(e.clientX, e.clientY);
    if (this.activeDraft.type === 'pen') {
      this.activeDraft.points.push(pt);
    } else {
      this.activeDraft.x2 = pt.x;
      this.activeDraft.y2 = pt.y;
    }
    this.render();
  }

  _onPointerUp() {
    if (!this.isDrawing || !this.activeDraft) return;
    this.isDrawing = false;
    const draft = this.activeDraft;
    this.activeDraft = null;

    if (draft.type === 'crop') {
      const x = Math.max(0, Math.min(draft.x1, draft.x2));
      const y = Math.max(0, Math.min(draft.y1, draft.y2));
      const w = Math.abs(draft.x2 - draft.x1);
      const h = Math.abs(draft.y2 - draft.y1);
      if (w >= 40 && h >= 40) {
        this.cropRect = {
          x: Math.round(x),
          y: Math.round(y),
          w: Math.round(Math.min(w, this.image.naturalWidth - x)),
          h: Math.round(Math.min(h, this.image.naturalHeight - y)),
        };
        this._syncCanvasSize();
        this._emitChange();
      }
      this.render();
      return;
    }

    const valid =
      draft.type === 'pen'
        ? draft.points.length >= 2
        : Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1) >= 8;

    if (valid) {
      this.annotations.push(draft);
      this.redoStack = [];
      this._emitChange();
    }
    this.render();
  }

  _emitChange() {
    this.callbacks.onChange?.({
      annotations: this.annotations,
      cropRect: this.cropRect,
    });
  }

  render() {
    if (!this.image) return;
    const ctx = this.ctx;
    const box = this._getViewBox();

    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // Draw cropped portion of native screenshot
    ctx.drawImage(
      this.image,
      box.x,
      box.y,
      box.w,
      box.h,
      0,
      0,
      this.canvas.width,
      this.canvas.height
    );

    ctx.save();
    ctx.translate(-box.x, -box.y);

    // 1. Render Blur/Pixelate redactions first so callouts stay legible on top
    for (const item of this.annotations) {
      if (item.type === 'blur') this._drawPixelate(ctx, item, box);
    }
    if (this.activeDraft?.type === 'blur') {
      this._drawPixelate(ctx, this.activeDraft, box);
    }

    // 2. Render vector annotations
    for (const item of this.annotations) {
      if (item.type !== 'blur') this._drawAnnotation(ctx, item);
    }

    // 3. Render active draft
    if (this.activeDraft && this.activeDraft.type !== 'blur') {
      if (this.activeDraft.type === 'crop') {
        this._drawCropOverlay(ctx, this.activeDraft, box);
      } else {
        this._drawAnnotation(ctx, this.activeDraft);
      }
    }

    ctx.restore();
  }

  _drawPixelate(ctx, item, box) {
    const x = Math.min(item.x1, item.x2);
    const y = Math.min(item.y1, item.y2);
    const w = Math.abs(item.x2 - item.x1);
    const h = Math.abs(item.y2 - item.y1);
    if (w < 6 || h < 6) return;

    // Intersect with viewBox
    const ix = Math.max(box.x, x);
    const iy = Math.max(box.y, y);
    const ix2 = Math.min(box.x + box.w, x + w);
    const iy2 = Math.min(box.y + box.h, y + h);
    const iw = ix2 - ix;
    const ih = iy2 - iy;
    if (iw <= 0 || ih <= 0) return;

    // Downsample to tiny offscreen canvas, then draw back without smoothing -> crisp irreversible pixelation
    const pixelSize = Math.max(10, Math.round(Math.min(iw, ih) / 8));
    const sw = Math.max(2, Math.round(iw / pixelSize));
    const sh = Math.max(2, Math.round(ih / pixelSize));

    const tmp = document.createElement('canvas');
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext('2d');
    tctx.drawImage(this.image, ix, iy, iw, ih, 0, 0, sw, sh);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, sw, sh, ix, iy, iw, ih);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(ix, iy, iw, ih);
    ctx.restore();
  }

  _drawCropOverlay(ctx, draft, box) {
    const x = Math.min(draft.x1, draft.x2);
    const y = Math.min(draft.y1, draft.y2);
    const w = Math.abs(draft.x2 - draft.x1);
    const h = Math.abs(draft.y2 - draft.y1);

    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.58)';
    ctx.fillRect(box.x, box.y, box.w, y - box.y);
    ctx.fillRect(box.x, y + h, box.w, box.y + box.h - (y + h));
    ctx.fillRect(box.x, y, x - box.x, h);
    ctx.fillRect(x + w, y, box.x + box.w - (x + w), h);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  _drawAnnotation(ctx, item) {
    ctx.save();
    ctx.strokeStyle = item.color || '#ef4444';
    ctx.fillStyle = item.color || '#ef4444';
    ctx.lineWidth = item.strokeWidth || 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (item.type === 'rect') {
      const x = Math.min(item.x1, item.x2);
      const y = Math.min(item.y1, item.y2);
      const w = Math.abs(item.x2 - item.x1);
      const h = Math.abs(item.y2 - item.y1);
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.stroke();
    } else if (item.type === 'arrow') {
      const angle = Math.atan2(item.y2 - item.y1, item.x2 - item.x1);
      const headLen = Math.max(16, (item.strokeWidth || 4) * 4.2);

      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.moveTo(item.x1, item.y1);
      ctx.lineTo(item.x2, item.y2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(item.x2, item.y2);
      ctx.lineTo(
        item.x2 - headLen * Math.cos(angle - Math.PI / 6),
        item.y2 - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        item.x2 - headLen * Math.cos(angle + Math.PI / 6),
        item.y2 - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
    } else if (item.type === 'pen' && item.points?.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(item.points[0].x, item.points[0].y);
      for (let i = 1; i < item.points.length; i++) {
        ctx.lineTo(item.points[i].x, item.points[i].y);
      }
      ctx.stroke();
    } else if (item.type === 'step') {
      const radius = item.size || 20;
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(item.x, item.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(radius * 1.15)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(item.number), item.x, item.y + 1);
    } else if (item.type === 'text') {
      const fontSize = item.fontSize || 20;
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      const metrics = ctx.measureText(item.text);
      const padX = 12;
      const padY = 8;
      const boxW = metrics.width + padX * 2;
      const boxH = fontSize + padY * 2;

      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = item.color || '#ef4444';
      ctx.beginPath();
      ctx.roundRect(item.x, item.y - boxH / 2, boxW, boxH, 8);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = item.color === '#ffffff' ? '#0f172a' : '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.text, item.x + padX, item.y + 1);
    }

    ctx.restore();
  }

  /**
   * Exports the flattened annotated screenshot as a PNG Data URL.
   */
  toPngDataUrl() {
    this.render();
    return this.canvas.toDataURL('image/png');
  }

  /**
   * Exports the flattened annotated screenshot as a PNG Blob (for clipboard/download).
   * @returns {Promise<Blob>}
   */
  async toPngBlob() {
    this.render();
    return new Promise((resolve, reject) => {
      this.canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode PNG image'));
      }, 'image/png');
    });
  }
}
