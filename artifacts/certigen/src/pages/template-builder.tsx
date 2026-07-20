import React, { useRef, useState, useEffect } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useCreateTemplate, useUpdateTemplate, useGetTemplate, TemplateInput, TemplateField } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Save, Upload, Type, Trash2, Layout, MousePointer2, Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";

// Predefined available fields
const PRESET_FIELDS = [
  { key: "student_name", label: "Student Name" },
  { key: "course_title", label: "Course Title" },
  { key: "issue_date", label: "Issue Date" },
  { key: "certificate_id", label: "Certificate ID" },
  { key: "custom_field_1", label: "Custom Field" },
];

const FONTS = [
  { value: "Inter", label: "Inter (Sans)" },
  { value: "Georgia", label: "Georgia (Serif)" },
  { value: "GreatVibes", label: "Great Vibes (Script)" },
  { value: "Playfair Display", label: "Playfair Display (Serif)" },
  { value: "Montserrat", label: "Montserrat (Sans)" },
];

export default function TemplateBuilder() {
  const params = useParams();
  const isEditing = !!params.id;
  const [_, setLocation] = useLocation();
  const { toast } = useToast();
  
  // Queries & Mutations
  const { data: existingTemplate, isLoading: isFetchingTemplate } = useGetTemplate(Number(params.id), { query: { enabled: isEditing, queryKey: ['template', params.id] } });
  const createMutation = useCreateTemplate();
  const updateMutation = useUpdateTemplate();

  // State
  const [name, setName] = useState("");
  const [backgroundImage, setBackgroundImage] = useState<string | null>(null);
  const [fields, setFields] = useState<TemplateField[]>([]);
  const [selectedFieldIdx, setSelectedFieldIdx] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Canvas Refs
  const containerRef = useRef<HTMLDivElement>(null);

  // Load existing data
  useEffect(() => {
    if (isEditing && existingTemplate) {
      setName(existingTemplate.name);
      setBackgroundImage(existingTemplate.backgroundImage || null);
      setFields(existingTemplate.fields);
    }
  }, [existingTemplate, isEditing]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      setBackgroundImage(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const addField = (preset: { key: string, label: string }) => {
    const newField: TemplateField = {
      key: preset.key,
      label: preset.label,
      xRatio: 0.5,
      yRatio: 0.5,
      fontSize: 24,
      fontFamily: "Inter",
      color: "#000000",
      align: "center",
      bold: false,
      italic: false
    };
    setFields([...fields, newField]);
    setSelectedFieldIdx(fields.length);
  };

  const updateSelectedField = (updates: Partial<TemplateField>) => {
    if (selectedFieldIdx === null) return;
    const newFields = [...fields];
    newFields[selectedFieldIdx] = { ...newFields[selectedFieldIdx], ...updates };
    setFields(newFields);
  };

  const removeSelectedField = () => {
    if (selectedFieldIdx === null) return;
    const newFields = fields.filter((_, i) => i !== selectedFieldIdx);
    setFields(newFields);
    setSelectedFieldIdx(null);
  };

  // Dragging logic
  const [isDragging, setIsDragging] = useState(false);

  const handlePointerDown = (e: React.PointerEvent, idx: number) => {
    e.stopPropagation();
    setSelectedFieldIdx(idx);
    setIsDragging(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging || selectedFieldIdx === null || !containerRef.current) return;
    
    const rect = containerRef.current.getBoundingClientRect();
    let xRatio = (e.clientX - rect.left) / rect.width;
    let yRatio = (e.clientY - rect.top) / rect.height;

    // Clamp
    xRatio = Math.max(0, Math.min(1, xRatio));
    yRatio = Math.max(0, Math.min(1, yRatio));

    updateSelectedField({ xRatio, yRatio });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (isDragging) {
      setIsDragging(false);
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast({ title: "Validation Error", description: "Template name is required.", variant: "destructive" });
      return;
    }

    setIsSaving(true);
    try {
      const payload: TemplateInput = {
        name,
        backgroundImage,
        fields
      };

      if (isEditing) {
        await updateMutation.mutateAsync({ id: Number(params.id), data: payload });
        toast({ title: "Success", description: "Template updated successfully." });
      } else {
        await createMutation.mutateAsync({ data: payload });
        toast({ title: "Success", description: "Template created successfully." });
      }
      setLocation("/templates");
    } catch (err) {
      toast({ title: "Error", description: "Failed to save template.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  if (isEditing && isFetchingTemplate) {
    return <div className="p-8"><Skeleton className="w-full h-[600px]" /></div>;
  }

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/templates"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <div>
            <h1 className="text-xl font-bold">{isEditing ? 'Edit Template' : 'New Template'}</h1>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Label htmlFor="templateName" className="sr-only">Template Name</Label>
            <Input 
              id="templateName"
              placeholder="e.g. Completion Certificate 2024" 
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-64"
            />
          </div>
          <Button onClick={handleSave} disabled={isSaving}>
            <Save className="mr-2 h-4 w-4" />
            {isSaving ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden mt-4 gap-6">
        
        {/* Left Sidebar - Add Fields */}
        <div className="w-64 flex flex-col gap-6 overflow-y-auto pr-2">
          <div>
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
              <Layout className="h-4 w-4" />
              Background
            </h3>
            <div className="grid gap-2">
              <Input 
                type="file" 
                accept="image/png, image/jpeg, image/svg+xml" 
                onChange={handleImageUpload}
                className="text-xs"
              />
              <p className="text-xs text-muted-foreground">Upload a PNG/JPG for the certificate base design.</p>
              {backgroundImage && (
                <Button variant="outline" size="sm" onClick={() => setBackgroundImage(null)} className="mt-2 text-destructive">
                  Remove Background
                </Button>
              )}
            </div>
          </div>

          <Separator />

          <div>
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
              <Type className="h-4 w-4" />
              Add Fields
            </h3>
            <div className="grid gap-2">
              {PRESET_FIELDS.map(preset => (
                <Button 
                  key={preset.key} 
                  variant="outline" 
                  size="sm" 
                  className="justify-start"
                  onClick={() => addField(preset)}
                >
                  <Plus className="mr-2 h-3 w-3" />
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* Center - Canvas Area */}
        <div className="flex-1 bg-muted/30 border rounded-lg overflow-hidden flex items-center justify-center relative p-4"
             onPointerMove={handlePointerMove}
             onPointerUp={handlePointerUp}
             onPointerLeave={handlePointerUp}>
          
          <div 
            ref={containerRef}
            className="relative bg-white shadow-xl max-w-full max-h-full"
            style={{ 
              aspectRatio: '1.414 / 1', // A4 Landscape ratio
              width: '100%',
              backgroundImage: backgroundImage ? `url(${backgroundImage})` : 'none',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              cursor: isDragging ? 'grabbing' : 'default'
            }}
            onClick={() => { if(!isDragging) setSelectedFieldIdx(null) }}
          >
            {!backgroundImage && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground border-2 border-dashed border-muted/50 m-4 rounded">
                <Upload className="h-12 w-12 mb-2 opacity-20" />
                <p>Upload a background image</p>
              </div>
            )}

            {/* Render Fields */}
            {fields.map((field, idx) => {
              const isSelected = selectedFieldIdx === idx;
              return (
                <div
                  key={idx}
                  className={`absolute transform -translate-x-1/2 -translate-y-1/2 p-2 border-2 cursor-grab active:cursor-grabbing select-none ${isSelected ? 'border-primary bg-primary/5' : 'border-transparent hover:border-muted-foreground/30'}`}
                  style={{
                    left: `${field.xRatio * 100}%`,
                    top: `${field.yRatio * 100}%`,
                    fontSize: `${field.fontSize}px`,
                    fontFamily: field.fontFamily,
                    color: field.color,
                    fontWeight: field.bold ? 'bold' : 'normal',
                    fontStyle: field.italic ? 'italic' : 'normal',
                    textAlign: field.align,
                    width: 'max-content',
                    minWidth: '200px'
                  }}
                  onPointerDown={(e) => handlePointerDown(e, idx)}
                >
                  [{field.label}]
                </div>
              );
            })}
          </div>

          {/* Hint Overlay */}
          <div className="absolute bottom-4 right-4 bg-background/80 backdrop-blur text-xs px-3 py-1.5 rounded shadow flex items-center gap-2 pointer-events-none">
            <MousePointer2 className="h-3 w-3" />
            Drag text fields to position them
          </div>
        </div>

        {/* Right Sidebar - Properties */}
        <div className="w-72 flex flex-col gap-6 overflow-y-auto pl-2">
          {selectedFieldIdx !== null && fields[selectedFieldIdx] ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm">Field Properties</h3>
                <Button variant="ghost" size="icon" onClick={removeSelectedField} className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>

              <div className="space-y-4">
                <div className="grid gap-2">
                  <Label>Label</Label>
                  <Input 
                    value={fields[selectedFieldIdx].label} 
                    onChange={(e) => updateSelectedField({ label: e.target.value })}
                  />
                </div>
                
                <div className="grid gap-2">
                  <Label>Variable Key</Label>
                  <Input 
                    value={fields[selectedFieldIdx].key} 
                    onChange={(e) => updateSelectedField({ key: e.target.value })}
                    className="font-mono text-xs"
                  />
                  <p className="text-[10px] text-muted-foreground">Used to map CSV column data.</p>
                </div>

                <div className="grid gap-2">
                  <Label>Font Family</Label>
                  <Select 
                    value={fields[selectedFieldIdx].fontFamily} 
                    onValueChange={(val) => updateSelectedField({ fontFamily: val })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FONTS.map(f => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-2">
                  <div className="flex justify-between">
                    <Label>Font Size</Label>
                    <span className="text-xs text-muted-foreground">{fields[selectedFieldIdx].fontSize}px</span>
                  </div>
                  <Slider 
                    min={8} 
                    max={120} 
                    step={1} 
                    value={[fields[selectedFieldIdx].fontSize]} 
                    onValueChange={([val]) => updateSelectedField({ fontSize: val })}
                  />
                </div>

                <div className="grid gap-2">
                  <Label>Color</Label>
                  <div className="flex gap-2">
                    <Input 
                      type="color" 
                      value={fields[selectedFieldIdx].color} 
                      onChange={(e) => updateSelectedField({ color: e.target.value })}
                      className="w-12 p-1 h-9"
                    />
                    <Input 
                      type="text" 
                      value={fields[selectedFieldIdx].color} 
                      onChange={(e) => updateSelectedField({ color: e.target.value })}
                      className="flex-1 uppercase font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <Button 
                    variant={fields[selectedFieldIdx].bold ? "default" : "outline"} 
                    size="sm"
                    onClick={() => updateSelectedField({ bold: !fields[selectedFieldIdx].bold })}
                    className="font-bold"
                  >
                    B
                  </Button>
                  <Button 
                    variant={fields[selectedFieldIdx].italic ? "default" : "outline"} 
                    size="sm"
                    onClick={() => updateSelectedField({ italic: !fields[selectedFieldIdx].italic })}
                    className="italic"
                  >
                    I
                  </Button>
                </div>
                
                <div className="grid gap-2">
                  <Label>Alignment</Label>
                  <div className="flex rounded-md border p-1">
                    {(['left', 'center', 'right'] as const).map(align => (
                      <Button
                        key={align}
                        variant={fields[selectedFieldIdx].align === align ? "secondary" : "ghost"}
                        size="sm"
                        className="flex-1 capitalize"
                        onClick={() => updateSelectedField({ align })}
                      >
                        {align}
                      </Button>
                    ))}
                  </div>
                </div>

              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-48 text-center text-muted-foreground bg-muted/20 rounded-lg border border-dashed">
              <MousePointer2 className="h-6 w-6 mb-2 opacity-50" />
              <p className="text-sm">Click a field on the canvas<br/>to edit its properties</p>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
