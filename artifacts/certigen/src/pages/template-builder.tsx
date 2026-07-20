import React, { useRef, useState, useEffect, useCallback, useLayoutEffect } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useCreateTemplate, useUpdateTemplate, useGetTemplate, TemplateInput, TemplateField } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ArrowLeft, Save, Upload, Type, Trash2, MousePointer2, Plus,
  RotateCcw, RotateCw, Eye, EyeOff, Layers, AlignLeft, AlignCenter, AlignRight,
  Bold, Italic, Move
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/* ─── Constants ─────────────────────────────────────────────────────────── */

const SNAP_POSITIONS = [0.25, 0.333, 0.5, 0.667, 0.75];
const SNAP_THRESHOLD = 0.015;
const CANVAS_REF_WIDTH = 1000; // template units reference width

const PRESET_FIELDS: { key: string; label: string }[] = [
  { key: "student_name",    label: "Student Name" },
  { key: "course_title",    label: "Course / Programme" },
  { key: "grade",           label: "Grade / Score" },
  { key: "issue_date",      label: "Date of Issue" },
  { key: "expiry_date",     label: "Expiry Date" },
  { key: "school_name",     label: "School / Institution" },
  { key: "department",      label: "Department" },
  { key: "principal_name",  label: "Principal Name" },
  { key: "student_id",      label: "Student ID" },
  { key: "certificate_id",  label: "Certificate ID" },
  { key: "batch_year",      label: "Batch Year" },
  { key: "custom_text",     label: "Custom Text" },
];

const FONTS = [
  { value: "Georgia",              label: "Georgia" },
  { value: "Playfair Display",     label: "Playfair Display" },
  { value: "Cinzel",               label: "Cinzel" },
  { value: "Cormorant Garamond",   label: "Cormorant Garamond" },
  { value: "EB Garamond",          label: "EB Garamond" },
  { value: "Libre Baskerville",    label: "Libre Baskerville" },
  { value: "Crimson Text",         label: "Crimson Text" },
  { value: "Dancing Script",       label: "Dancing Script" },
  { value: "Montserrat",           label: "Montserrat" },
  { value: "Lato",                 label: "Lato" },
  { value: "Inter",                label: "Inter" },
];

/* ─── Helpers ────────────────────────────────────────────────────────────── */

function snapVal(v: number): { value: number; snapPos: number | null } {
  for (const pos of SNAP_POSITIONS) {
    if (Math.abs(v - pos) < SNAP_THRESHOLD) return { value: pos, snapPos: pos };
  }
  return { value: v, snapPos: null };
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

/* ─── Component ──────────────────────────────────────────────────────────── */

export default function TemplateBuilder() {
  const params = useParams();
  const isEditing = !!params.id;
  const [_, setLocation] = useLocation();
  const { toast } = useToast();

  /* queries */
  const { data: existingTemplate, isLoading: isFetching } = useGetTemplate(
    Number(params.id),
    { query: { enabled: isEditing, queryKey: ["template", params.id] } }
  );
  const createMut = useCreateTemplate();
  const updateMut = useUpdateTemplate();

  /* core state */
  const [name, setName]                     = useState("");
  const [bgImage, setBgImage]               = useState<string | null>(null);
  const [fields, setFields]                 = useState<TemplateField[]>([]);
  const [selIdx, setSelIdx]                 = useState<number | null>(null);
  const [isSaving, setIsSaving]             = useState(false);
  const [preview, setPreview]               = useState(false);
  const [customKey, setCustomKey]           = useState("");
  const [customLabel, setCustomLabel]       = useState("");
  const [showCustom, setShowCustom]         = useState(false);

  /* undo / redo */
  const [undoStack, setUndoStack] = useState<TemplateField[][]>([]);
  const [redoStack, setRedoStack] = useState<TemplateField[][]>([]);

  /* canvas */
  const containerRef  = useRef<HTMLDivElement>(null);
  const [cw, setCw]   = useState(800); // canvas display width in px

  /* drag */
  const [dragging, setDragging]     = useState(false);
  const [dragMode, setDragMode]     = useState<"move" | "resize">("move");
  const [snapX, setSnapX]           = useState<number | null>(null);
  const [snapY, setSnapY]           = useState<number | null>(null);
  const dragOrigin = useRef<{
    cx: number; cy: number;
    xRatio: number; yRatio: number; fontSize: number;
  } | null>(null);

  /* track container width */
  useLayoutEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setCw(w);
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  /* load existing */
  useEffect(() => {
    if (isEditing && existingTemplate) {
      setName(existingTemplate.name);
      setBgImage(existingTemplate.backgroundImage || null);
      setFields(existingTemplate.fields);
    }
  }, [existingTemplate, isEditing]);

  /* keyboard shortcuts */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      const tag  = (e.target as HTMLElement).tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA";

      if (meta && e.key === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      if (meta && (e.key === "y" || (e.key === "z" && e.shiftKey))) { e.preventDefault(); redo(); }

      if (!inInput && selIdx !== null) {
        if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); removeField(selIdx); }

        if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) {
          e.preventDefault();
          const step = e.shiftKey ? 0.01 : 0.002;
          setFields(prev => {
            const next = [...prev];
            const f = { ...next[selIdx] };
            if (e.key === "ArrowLeft")  f.xRatio = clamp(f.xRatio - step, 0, 1);
            if (e.key === "ArrowRight") f.xRatio = clamp(f.xRatio + step, 0, 1);
            if (e.key === "ArrowUp")    f.yRatio = clamp(f.yRatio - step, 0, 1);
            if (e.key === "ArrowDown")  f.yRatio = clamp(f.yRatio + step, 0, 1);
            next[selIdx] = f;
            return next;
          });
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selIdx]);

  /* undo helpers */
  const pushUndo = useCallback((snapshot: TemplateField[]) => {
    setUndoStack(s => [...s.slice(-30), snapshot]);
    setRedoStack([]);
  }, []);

  const undo = () => {
    setUndoStack(s => {
      if (s.length === 0) return s;
      const prev = s[s.length - 1];
      setRedoStack(r => [fields, ...r.slice(0, 29)]);
      setFields(prev);
      setSelIdx(null);
      return s.slice(0, -1);
    });
  };

  const redo = () => {
    setRedoStack(s => {
      if (s.length === 0) return s;
      const next = s[0];
      setUndoStack(r => [...r, fields]);
      setFields(next);
      setSelIdx(null);
      return s.slice(1);
    });
  };

  /* image upload */
  const handleBgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => setBgImage(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  /* add field */
  const addField = (key: string, label: string) => {
    pushUndo(fields);
    // deduplicate key
    let finalKey = key;
    let n = 2;
    while (fields.some(f => f.key === finalKey)) finalKey = `${key}_${n++}`;

    const f: TemplateField = {
      key: finalKey, label,
      xRatio: 0.5, yRatio: 0.5,
      fontSize: 40,
      fontFamily: "Playfair Display",
      color: "#1a1a1a",
      align: "center",
      bold: false, italic: false,
    };
    setFields(prev => { const next = [...prev, f]; setSelIdx(next.length - 1); return next; });
  };

  /* update field by idx */
  const updateField = (idx: number, updates: Partial<TemplateField>) => {
    setFields(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], ...updates };
      return next;
    });
  };

  /* remove field */
  const removeField = (idx: number) => {
    pushUndo(fields);
    setFields(prev => prev.filter((_, i) => i !== idx));
    setSelIdx(null);
  };

  /* ── Pointer drag ──────────────────────────────────────────────────────── */

  const onFieldPointerDown = (e: React.PointerEvent, idx: number, mode: "move" | "resize" = "move") => {
    e.stopPropagation();
    // push undo snapshot at drag start
    pushUndo(fields);
    setSelIdx(idx);
    setDragging(true);
    setDragMode(mode);
    dragOrigin.current = {
      cx: e.clientX, cy: e.clientY,
      xRatio: fields[idx].xRatio,
      yRatio: fields[idx].yRatio,
      fontSize: fields[idx].fontSize,
    };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onCanvasPointerMove = (e: React.PointerEvent) => {
    if (!dragging || selIdx === null || !containerRef.current || !dragOrigin.current) return;
    const rect = containerRef.current.getBoundingClientRect();

    if (dragMode === "move") {
      const dxR = (e.clientX - dragOrigin.current.cx) / rect.width;
      const dyR = (e.clientY - dragOrigin.current.cy) / rect.height;

      const rawX = clamp(dragOrigin.current.xRatio + dxR, 0, 1);
      const rawY = clamp(dragOrigin.current.yRatio + dyR, 0, 1);

      const sx = snapVal(rawX);
      const sy = snapVal(rawY);
      setSnapX(sx.snapPos);
      setSnapY(sy.snapPos);

      updateField(selIdx, { xRatio: sx.value, yRatio: sy.value });
    } else {
      // resize = drag down → bigger font
      const dy = e.clientY - dragOrigin.current.cy;
      const newSize = clamp(Math.round(dragOrigin.current.fontSize + dy * 0.4), 6, 200);
      updateField(selIdx, { fontSize: newSize });
    }
  };

  const onCanvasPointerUp = (e: React.PointerEvent) => {
    if (dragging) {
      setDragging(false);
      setSnapX(null);
      setSnapY(null);
      dragOrigin.current = null;
      try { (e.target as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
    }
  };

  /* save */
  const handleSave = async () => {
    if (!name.trim()) {
      toast({ title: "Name required", description: "Please give the template a name.", variant: "destructive" });
      return;
    }
    setIsSaving(true);
    try {
      const payload: TemplateInput = { name, backgroundImage: bgImage, fields };
      if (isEditing) {
        await updateMut.mutateAsync({ id: Number(params.id), data: payload });
        toast({ title: "Saved!", description: "Template updated." });
      } else {
        await createMut.mutateAsync({ data: payload });
        toast({ title: "Created!", description: "Template saved successfully." });
      }
      setLocation("/templates");
    } catch {
      toast({ title: "Error", description: "Could not save the template.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  /* scale font for WYSIWYG display */
  const sf = (fontSize: number) => fontSize * (cw / CANVAS_REF_WIDTH);

  const sel = selIdx !== null ? fields[selIdx] : null;

  if (isEditing && isFetching) {
    return <div className="p-8"><Skeleton className="w-full h-[600px]" /></div>;
  }

  return (
    <div className="flex flex-col" style={{ height: "calc(100vh - 4rem)" }}>

      {/* ══ HEADER ══════════════════════════════════════════════════════════ */}
      <div className="flex items-center justify-between px-2 py-2 border-b bg-background shrink-0 gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/templates"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <Input
            placeholder="Template name…"
            value={name}
            onChange={e => setName(e.target.value)}
            className="w-52 h-8 font-semibold text-sm"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={undo}
            disabled={undoStack.length === 0} title="Undo (Ctrl+Z)">
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={redo}
            disabled={redoStack.length === 0} title="Redo (Ctrl+Y)">
            <RotateCw className="h-3.5 w-3.5" />
          </Button>

          <Separator orientation="vertical" className="h-5 mx-1" />

          <Button
            variant={preview ? "secondary" : "ghost"}
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={() => setPreview(p => !p)}
          >
            {preview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {preview ? "Edit mode" : "Preview"}
          </Button>

          <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={handleSave} disabled={isSaving}>
            <Save className="h-3.5 w-3.5" />
            {isSaving ? "Saving…" : "Save Template"}
          </Button>
        </div>
      </div>

      {/* ══ BODY ════════════════════════════════════════════════════════════ */}
      <div className="flex flex-1 overflow-hidden">

        {/* ── LEFT PANEL ──────────────────────────────────────────────── */}
        {!preview && (
          <div className="w-56 border-r flex flex-col overflow-y-auto bg-background shrink-0">

            {/* Background */}
            <div className="p-3 border-b">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Background</p>
              <label className="flex flex-col items-center gap-1.5 border-2 border-dashed rounded-lg p-3 cursor-pointer hover:border-primary/60 transition-colors text-center group">
                <Upload className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                <span className="text-[11px] text-muted-foreground leading-tight">Click to upload<br />PNG / JPG image</span>
                <input type="file" accept="image/*" onChange={handleBgUpload} className="hidden" />
              </label>
              {bgImage && (
                <>
                  <div className="mt-2 rounded overflow-hidden border h-16 bg-muted">
                    <img src={bgImage} className="w-full h-full object-cover" alt="bg preview" />
                  </div>
                  <Button variant="ghost" size="sm" className="w-full mt-1 text-destructive hover:text-destructive text-xs h-7"
                    onClick={() => setBgImage(null)}>
                    Remove background
                  </Button>
                </>
              )}
            </div>

            {/* Add Field presets */}
            <div className="p-3 border-b">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Add Field</p>
              <div className="grid gap-0.5">
                {PRESET_FIELDS.map(p => (
                  <button key={p.key} onClick={() => addField(p.key, p.label)}
                    className="flex items-center gap-1.5 text-left w-full px-2 py-1 rounded text-xs hover:bg-muted transition-colors">
                    <Plus className="h-3 w-3 shrink-0 text-muted-foreground" />
                    {p.label}
                  </button>
                ))}

                {/* Custom field */}
                {showCustom ? (
                  <div className="mt-2 space-y-1.5">
                    <Input placeholder="Key (e.g. award_type)" value={customKey}
                      onChange={e => setCustomKey(e.target.value)} className="h-7 text-xs font-mono" />
                    <Input placeholder="Label (visible on cert)" value={customLabel}
                      onChange={e => setCustomLabel(e.target.value)} className="h-7 text-xs" />
                    <div className="flex gap-1">
                      <Button size="sm" className="flex-1 h-7 text-xs" onClick={() => {
                        if (!customKey.trim() || !customLabel.trim()) return;
                        addField(customKey.trim(), customLabel.trim());
                        setCustomKey(""); setCustomLabel(""); setShowCustom(false);
                      }}>Add</Button>
                      <Button size="sm" variant="ghost" className="flex-1 h-7 text-xs"
                        onClick={() => setShowCustom(false)}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => setShowCustom(true)}
                    className="flex items-center gap-1.5 text-left w-full px-2 py-1 rounded text-xs hover:bg-muted transition-colors text-primary mt-0.5">
                    <Plus className="h-3 w-3 shrink-0" />
                    Custom field…
                  </button>
                )}
              </div>
            </div>

            {/* Layer list */}
            <div className="p-3 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-1">
                <Layers className="h-3 w-3" /> Layers {fields.length > 0 && `(${fields.length})`}
              </p>
              {fields.length === 0
                ? <p className="text-[11px] text-muted-foreground text-center py-3">No fields yet</p>
                : (
                  <div className="space-y-0.5">
                    {[...fields].reverse().map((f, revIdx) => {
                      const idx = fields.length - 1 - revIdx;
                      const isSel = selIdx === idx;
                      return (
                        <div key={idx}
                          className={cn(
                            "flex items-center gap-1.5 w-full text-left px-2 py-1.5 rounded text-xs transition-colors cursor-pointer group",
                            isSel ? "bg-primary/15 text-primary font-semibold" : "hover:bg-muted"
                          )}
                          onClick={() => setSelIdx(idx)}
                        >
                          <Type className="h-3 w-3 shrink-0 opacity-40" />
                          <span className="truncate flex-1">{f.label}</span>
                          <button
                            className="opacity-0 group-hover:opacity-60 hover:!opacity-100 text-destructive shrink-0"
                            onClick={e => { e.stopPropagation(); removeField(idx); }}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )
              }
            </div>
          </div>
        )}

        {/* ── CANVAS AREA ─────────────────────────────────────────────── */}
        <div
          className="flex-1 flex items-center justify-center overflow-hidden relative"
          style={{
            background: "repeating-conic-gradient(#e5e7eb 0% 25%, #f9fafb 0% 50%) 0 0 / 24px 24px",
          }}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={onCanvasPointerUp}
          onPointerLeave={onCanvasPointerUp}
        >
          <div
            ref={containerRef}
            className="relative bg-white shadow-2xl"
            style={{
              aspectRatio: "1.414 / 1",
              width: "calc(100% - 3rem)",
              maxWidth: 920,
              backgroundImage: bgImage ? `url(${bgImage})` : "none",
              backgroundSize: "cover",
              backgroundPosition: "center",
              cursor: dragging ? "grabbing" : "default",
            }}
            onClick={() => { if (!dragging && !preview) setSelIdx(null); }}
          >
            {/* Empty state */}
            {!bgImage && (
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <Upload className="h-12 w-12 opacity-10 mb-3" />
                <p className="text-sm text-muted-foreground opacity-40">Upload a background image to get started</p>
              </div>
            )}

            {/* Snap guides */}
            {snapX !== null && (
              <div className="absolute inset-y-0 pointer-events-none z-30"
                style={{ left: `${snapX * 100}%`, width: 1, background: "#3b82f6", opacity: 0.8 }} />
            )}
            {snapY !== null && (
              <div className="absolute inset-x-0 pointer-events-none z-30"
                style={{ top: `${snapY * 100}%`, height: 1, background: "#3b82f6", opacity: 0.8 }} />
            )}

            {/* Fields */}
            {fields.map((field, idx) => {
              const isSel = selIdx === idx && !preview;
              const fs    = sf(field.fontSize);

              return (
                <div
                  key={idx}
                  className="absolute"
                  style={{
                    left: `${field.xRatio * 100}%`,
                    top: `${field.yRatio * 100}%`,
                    transform: "translate(-50%, -50%)",
                    zIndex: isSel ? 20 : 5,
                    cursor: preview ? "default" : (dragging && isSel ? "grabbing" : "grab"),
                  }}
                  onPointerDown={preview ? undefined : e => onFieldPointerDown(e, idx, "move")}
                >
                  {/* Selection ring */}
                  {isSel && (
                    <div className="absolute inset-0 -m-1 border-2 border-blue-500 rounded-sm pointer-events-none" />
                  )}

                  {/* Field text */}
                  <div
                    className="select-none whitespace-nowrap relative"
                    style={{
                      fontSize:    `${fs}px`,
                      fontFamily:  `"${field.fontFamily}", Georgia, serif`,
                      color:       field.color,
                      fontWeight:  field.bold ? "bold" : "normal",
                      fontStyle:   field.italic ? "italic" : "normal",
                      textAlign:   field.align,
                      lineHeight:  1.2,
                      padding:     `${fs * 0.1}px ${fs * 0.25}px`,
                      minWidth:    `${fs * 4}px`,
                    }}
                  >
                    {field.label}
                  </div>

                  {/* Move handle (top-left badge) */}
                  {isSel && !preview && (
                    <div
                      className="absolute -top-5 left-0 bg-blue-500 text-white text-[9px] px-1.5 py-0.5 rounded-t flex items-center gap-1 cursor-grab select-none pointer-events-none"
                    >
                      <Move className="h-2.5 w-2.5" /> {field.label}
                    </div>
                  )}

                  {/* Resize handle (bottom-right) */}
                  {isSel && !preview && (
                    <div
                      title="Drag down to increase font size"
                      className="absolute bg-blue-500 border-2 border-white rounded cursor-se-resize z-30"
                      style={{ width: 10, height: 10, right: -5, bottom: -5 }}
                      onPointerDown={e => { e.stopPropagation(); onFieldPointerDown(e, idx, "resize"); }}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Hint bar */}
          {!preview && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-background/90 backdrop-blur text-[11px] px-3 py-1.5 rounded-full shadow flex items-center gap-2 pointer-events-none border">
              <MousePointer2 className="h-3 w-3" />
              Drag to move · Corner handle → resize · Arrow keys nudge · Del removes
            </div>
          )}

          {preview && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-[11px] px-3 py-1.5 rounded-full shadow flex items-center gap-2">
              <Eye className="h-3 w-3" />
              Preview mode — click "Edit mode" to make changes
            </div>
          )}
        </div>

        {/* ── RIGHT PANEL — Properties ─────────────────────────────────── */}
        {!preview && (
          <div className="w-68 border-l flex flex-col overflow-y-auto bg-background shrink-0" style={{ width: 272 }}>
            {sel !== null && selIdx !== null ? (
              <div className="p-4 space-y-4">

                {/* Header */}
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Properties</p>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:bg-destructive/10"
                    onClick={() => removeField(selIdx)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>

                {/* Label */}
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Display Label</Label>
                  <Input
                    value={sel.label}
                    onChange={e => updateField(selIdx, { label: e.target.value })}
                    className="h-8 text-sm"
                    placeholder="e.g. Student Name"
                  />
                </div>

                {/* Variable key */}
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Variable Key <span className="text-muted-foreground/60">(CSV column name)</span></Label>
                  <Input
                    value={sel.key}
                    onChange={e => updateField(selIdx, { key: e.target.value })}
                    className="h-8 text-xs font-mono"
                    placeholder="student_name"
                  />
                </div>

                <Separator />

                {/* Font family */}
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Font</Label>
                  <Select value={sel.fontFamily} onValueChange={v => updateField(selIdx, { fontFamily: v })}>
                    <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FONTS.map(f => (
                        <SelectItem key={f.value} value={f.value}>
                          <span style={{ fontFamily: `"${f.value}", serif` }}>{f.label}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Font size */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-muted-foreground">Size</Label>
                    <div className="flex items-center gap-1">
                      <Input
                        type="number" min={6} max={200} step={1}
                        value={sel.fontSize}
                        onChange={e => updateField(selIdx, { fontSize: Number(e.target.value) })}
                        className="h-7 w-16 text-right text-xs"
                      />
                      <span className="text-xs text-muted-foreground">pt</span>
                    </div>
                  </div>
                  <Slider
                    min={6} max={120} step={1}
                    value={[sel.fontSize]}
                    onValueChange={([v]) => updateField(selIdx, { fontSize: v })}
                  />
                </div>

                {/* Style + Alignment */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Style &amp; Alignment</Label>
                  <div className="flex gap-1">
                    <Button
                      variant={sel.bold ? "default" : "outline"} size="icon"
                      className="h-8 w-9 font-bold text-base flex-1"
                      onClick={() => updateField(selIdx, { bold: !sel.bold })}
                    ><Bold className="h-3.5 w-3.5" /></Button>
                    <Button
                      variant={sel.italic ? "default" : "outline"} size="icon"
                      className="h-8 w-9 italic flex-1"
                      onClick={() => updateField(selIdx, { italic: !sel.italic })}
                    ><Italic className="h-3.5 w-3.5" /></Button>
                    <Separator orientation="vertical" className="h-8" />
                    {(["left", "center", "right"] as const).map(a => (
                      <Button key={a}
                        variant={sel.align === a ? "default" : "outline"} size="icon"
                        className="h-8 w-9 flex-1"
                        onClick={() => updateField(selIdx, { align: a })}
                      >
                        {a === "left" && <AlignLeft className="h-3.5 w-3.5" />}
                        {a === "center" && <AlignCenter className="h-3.5 w-3.5" />}
                        {a === "right" && <AlignRight className="h-3.5 w-3.5" />}
                      </Button>
                    ))}
                  </div>
                </div>

                {/* Color */}
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Color</Label>
                  <div className="flex gap-2 items-center">
                    <input
                      type="color"
                      value={sel.color}
                      onChange={e => updateField(selIdx, { color: e.target.value })}
                      className="h-9 w-12 rounded border p-0.5 cursor-pointer shrink-0"
                    />
                    <Input
                      value={sel.color}
                      onChange={e => updateField(selIdx, { color: e.target.value })}
                      className="flex-1 h-9 font-mono uppercase text-xs"
                      maxLength={7}
                    />
                  </div>
                </div>

                <Separator />

                {/* Exact position */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Exact Position (%)</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["xRatio", "yRatio"] as const).map(axis => (
                      <div key={axis} className="space-y-0.5">
                        <Label className="text-[10px] text-muted-foreground">{axis === "xRatio" ? "Left →" : "Top ↓"}</Label>
                        <Input
                          type="number" min={0} max={100} step={0.1}
                          value={Math.round(sel[axis] * 1000) / 10}
                          onChange={e => updateField(selIdx, { [axis]: clamp(Number(e.target.value) / 100, 0, 1) })}
                          className="h-7 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live preview swatch */}
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Live Preview</Label>
                  <div className="border rounded-lg bg-muted/30 flex items-center justify-center p-3 overflow-hidden" style={{ minHeight: 56 }}>
                    <span style={{
                      fontFamily:  `"${sel.fontFamily}", Georgia, serif`,
                      fontSize:    clamp(sel.fontSize * 0.4, 12, 36),
                      fontWeight:  sel.bold ? "bold" : "normal",
                      fontStyle:   sel.italic ? "italic" : "normal",
                      color:       sel.color,
                      textAlign:   sel.align,
                    }}>
                      {sel.label || "Sample Text"}
                    </span>
                  </div>
                </div>

              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center p-8 text-muted-foreground">
                <div className="w-14 h-14 rounded-full bg-muted/50 flex items-center justify-center mb-4">
                  <MousePointer2 className="h-6 w-6 opacity-40" />
                </div>
                <p className="text-sm font-medium">No field selected</p>
                <p className="text-xs mt-1 opacity-60 leading-relaxed">
                  Click any field on the canvas<br />to edit its properties here
                </p>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
