import React, { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useListTemplates, useCreateJob } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { UploadCloud, FileText, CheckCircle2, ChevronRight, Download, Wand2, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

// We'll import dynamically when needed to save bundle size on initial load if possible, 
// but standard static imports are fine for this React app context
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';

type GenerationStep = 1 | 2 | 3 | 4 | 5;

export default function GenerationWizard() {
  const [_, setLocation] = useLocation();
  const { toast } = useToast();
  const { data: templates, isLoading: isTemplatesLoading } = useListTemplates();
  const createJobMutation = useCreateJob();

  // Wizard State
  const [step, setStep] = useState<GenerationStep>(1);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  
  // Data State
  const [rawData, setRawData] = useState<any[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [pastedText, setPastedText] = useState("");
  
  // Mapping State (FieldKey -> ColumnName)
  const [fieldMapping, setFieldMapping] = useState<Record<string, string>>({});
  
  // Generation State
  const [progress, setProgress] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedCount, setGeneratedCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  // Derived Values
  const selectedTemplate = templates?.find(t => t.id.toString() === selectedTemplateId);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  // Parse Text Input
  const handleTextParse = () => {
    if (!pastedText.trim()) return;
    const lines = pastedText.split('\n').filter(l => l.trim().length > 0);
    // Simple 1-column dataset
    const data = lines.map(line => ({ "Name": line.trim() }));
    setColumns(["Name"]);
    setRawData(data);
    setStep(3);
    autoMapFields(["Name"]);
  };

  // Handle File Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const ext = file.name.split('.').pop()?.toLowerCase();
      let data: any[] = [];
      let cols: string[] = [];

      if (ext === 'csv' || ext === 'xlsx') {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer);
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json(worksheet);
        
        if (jsonData.length > 0) {
          data = jsonData;
          cols = Object.keys(jsonData[0] as object);
        }
      } else if (ext === 'docx') {
        const buffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer: buffer });
        const lines = result.value.split('\n').filter(l => l.trim().length > 0);
        data = lines.map(line => ({ "Name": line.trim() }));
        cols = ["Name"];
      } else if (ext === 'txt') {
        const text = await file.text();
        const lines = text.split('\n').filter(l => l.trim().length > 0);
        data = lines.map(line => ({ "Name": line.trim() }));
        cols = ["Name"];
      } else {
        throw new Error("Unsupported file type.");
      }

      if (data.length === 0) {
        toast({ title: "Empty file", description: "No data could be extracted.", variant: "destructive" });
        return;
      }

      setColumns(cols);
      setRawData(data);
      autoMapFields(cols);
      setStep(3);
    } catch (err: any) {
      toast({ title: "Error parsing file", description: err.message, variant: "destructive" });
    }
  };

  const autoMapFields = (availableColumns: string[]) => {
    if (!selectedTemplate) return;
    const newMapping: Record<string, string> = {};
    
    selectedTemplate.fields.forEach(field => {
      // 1. Exact match (case insensitive)
      let match = availableColumns.find(c => c.toLowerCase() === field.key.toLowerCase() || c.toLowerCase() === field.label.toLowerCase());
      
      // 2. If 'student_name' or similar, try to map to 'Name'
      if (!match && field.key.includes('name')) {
        match = availableColumns.find(c => c.toLowerCase().includes('name'));
      }
      
      if (match) {
        newMapping[field.key] = match;
      } else if (availableColumns.length === 1) {
        // If there's only 1 column, just map everything to it
        newMapping[field.key] = availableColumns[0];
      }
    });
    
    setFieldMapping(newMapping);
  };

  // Render Preview
  useEffect(() => {
    if (step === 3 && selectedTemplate && rawData.length > 0) {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const img = new Image();
      img.onload = () => {
        // Set canvas to a fixed preview size, e.g. 800px wide
        canvas.width = 800;
        canvas.height = 800 * (img.height / img.width);
        
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        
        const previewRow = rawData[0];
        
        selectedTemplate.fields.forEach(field => {
          const colName = fieldMapping[field.key];
          const textValue = (colName && previewRow[colName]) ? String(previewRow[colName]) : `[${field.label}]`;
          
          ctx.font = `${field.italic ? 'italic ' : ''}${field.bold ? 'bold ' : ''}${field.fontSize * (canvas.width/1000)}px ${field.fontFamily}, sans-serif`;
          ctx.fillStyle = field.color;
          ctx.textAlign = field.align as CanvasTextAlign;
          ctx.textBaseline = 'middle';
          
          const x = field.xRatio * canvas.width;
          const y = field.yRatio * canvas.height;
          
          ctx.fillText(textValue, x, y);
        });
      };
      if (selectedTemplate.backgroundImage) {
        img.src = selectedTemplate.backgroundImage;
      } else {
        // blank white
        canvas.width = 800; canvas.height = 566;
        ctx.fillStyle = 'white';
        ctx.fillRect(0,0,800,566);
      }
    }
  }, [step, fieldMapping, selectedTemplate, rawData]);

  const generateCertificates = async () => {
    if (!selectedTemplate) return;
    setIsGenerating(true);
    setStep(4);
    setProgress(0);
    
    try {
      const zip = new JSZip();
      let success = 0;
      let failed = 0;

      // Create a hidden canvas for actual generation
      const renderCanvas = document.createElement('canvas');
      const ctx = renderCanvas.getContext('2d');
      if (!ctx) throw new Error("Canvas not supported");

      // Load BG Image
      const img = new Image();
      let hasBg = false;
      if (selectedTemplate.backgroundImage) {
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = selectedTemplate.backgroundImage as string;
        });
        hasBg = true;
        renderCanvas.width = img.width;
        renderCanvas.height = img.height;
      } else {
        renderCanvas.width = 1754; // A4 150dpi
        renderCanvas.height = 1240;
      }

      // Process in chunks to avoid UI freeze
      const chunkSize = 10;
      for (let i = 0; i < rawData.length; i += chunkSize) {
        const chunk = rawData.slice(i, i + chunkSize);
        
        for (const row of chunk) {
          // Check required fields (assuming all mapped are required)
          let hasEmpty = false;
          
          if (hasBg) {
            ctx.drawImage(img, 0, 0, renderCanvas.width, renderCanvas.height);
          } else {
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, renderCanvas.width, renderCanvas.height);
          }

          selectedTemplate.fields.forEach(field => {
            const colName = fieldMapping[field.key];
            const textValue = (colName && row[colName]) ? String(row[colName]) : '';
            if (!textValue) hasEmpty = true;
            
            ctx.font = `${field.italic ? 'italic ' : ''}${field.bold ? 'bold ' : ''}${field.fontSize * (renderCanvas.width/1000)}px ${field.fontFamily}, sans-serif`;
            ctx.fillStyle = field.color;
            ctx.textAlign = field.align as CanvasTextAlign;
            ctx.textBaseline = 'middle';
            
            const x = field.xRatio * renderCanvas.width;
            const y = field.yRatio * renderCanvas.height;
            ctx.fillText(textValue, x, y);
          });

          if (hasEmpty) {
            failed++;
          } else {
            // Add to PDF
            const pdf = new jsPDF({
              orientation: renderCanvas.width > renderCanvas.height ? 'landscape' : 'portrait',
              unit: 'px',
              format: [renderCanvas.width, renderCanvas.height]
            });
            
            const imgData = renderCanvas.toDataURL('image/jpeg', 0.95);
            pdf.addImage(imgData, 'JPEG', 0, 0, renderCanvas.width, renderCanvas.height);
            
            // Generate filename based on primary field (student name)
            const mainNameCol = Object.values(fieldMapping)[0] || 'Certificate';
            const fileName = `${row[mainNameCol] || `Cert_${success}`}.pdf`.replace(/[^a-z0-9.]/gi, '_');
            
            zip.file(fileName, pdf.output('arraybuffer'));
            success++;
          }
        }
        
        // Update progress
        setProgress(Math.round(((i + chunk.length) / rawData.length) * 100));
        setGeneratedCount(success);
        setFailedCount(failed);
        
        // Yield to browser
        await new Promise(r => setTimeout(r, 0));
      }

      // Generate Zip
      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      setDownloadUrl(url);
      
      // Auto download
      const a = document.createElement('a');
      a.href = url;
      a.download = `Certificates_${selectedTemplate.name.replace(/\s+/g, '_')}.zip`;
      a.click();
      
      // Record Job
      await createJobMutation.mutateAsync({
        data: {
          templateId: selectedTemplate.id,
          status: failed > 0 && success === 0 ? "failed" : "completed",
          recipientCount: success,
          failedCount: failed
        }
      });
      
      setStep(5);
    } catch (err: any) {
      toast({ title: "Generation failed", description: err.message, variant: "destructive" });
      setStep(3); // Go back
    } finally {
      setIsGenerating(false);
    }
  };


  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Progress Header */}
      <div className="flex items-center justify-between mb-8 relative">
        <div className="absolute top-1/2 left-0 w-full h-0.5 bg-muted -z-10"></div>
        {[
          { num: 1, label: "Template" },
          { num: 2, label: "Data" },
          { num: 3, label: "Map" },
          { num: 4, label: "Generate" }
        ].map((s) => (
          <div key={s.num} className="flex flex-col items-center gap-2 bg-background px-2">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${step >= s.num ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
              {step > s.num && s.num < 4 ? <CheckCircle2 className="h-5 w-5" /> : s.num}
            </div>
            <span className={`text-xs font-medium ${step >= s.num ? 'text-foreground' : 'text-muted-foreground'}`}>{s.label}</span>
          </div>
        ))}
      </div>

      <Card>
        {step === 1 && (
          <>
            <CardHeader>
              <CardTitle>Select a Template</CardTitle>
              <CardDescription>Choose the certificate design you want to generate.</CardDescription>
            </CardHeader>
            <CardContent>
              {isTemplatesLoading ? (
                <div className="h-20 bg-muted animate-pulse rounded-md" />
              ) : templates?.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground mb-4">You need to create a template first.</p>
                  <Button asChild><Link href="/templates/new">Create Template</Link></Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {templates?.map(t => (
                    <div 
                      key={t.id}
                      onClick={() => setSelectedTemplateId(t.id.toString())}
                      className={`cursor-pointer rounded-lg border-2 p-4 transition-all ${selectedTemplateId === t.id.toString() ? 'border-primary bg-primary/5' : 'border-transparent bg-card hover:border-border'}`}
                    >
                      <h4 className="font-semibold">{t.name}</h4>
                      <p className="text-sm text-muted-foreground mt-1">{t.fields.length} variables defined</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
            <CardFooter className="justify-end">
              <Button disabled={!selectedTemplateId} onClick={() => setStep(2)}>
                Next Step <ChevronRight className="ml-2 h-4 w-4" />
              </Button>
            </CardFooter>
          </>
        )}

        {step === 2 && (
          <>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" onClick={() => setStep(1)} className="-ml-2"><ArrowLeft className="h-4 w-4" /></Button>
                <div>
                  <CardTitle>Provide Recipient Data</CardTitle>
                  <CardDescription>Upload a spreadsheet or paste a list of names.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="border-2 border-dashed rounded-xl p-12 text-center bg-muted/20 relative hover:bg-muted/40 transition-colors">
                <input 
                  type="file" 
                  accept=".csv,.xlsx,.xls,.docx,.txt"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  onChange={handleFileUpload}
                />
                <UploadCloud className="h-10 w-10 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium">Click or drag a file to upload</h3>
                <p className="text-sm text-muted-foreground mt-1">Supports CSV, Excel (XLSX), Word (DOCX), or TXT</p>
              </div>
              
              <div className="relative">
                <div className="absolute inset-0 flex items-center"><span className="w-full border-t" /></div>
                <div className="relative flex justify-center text-xs uppercase"><span className="bg-card px-2 text-muted-foreground">Or paste manually</span></div>
              </div>
              
              <div className="space-y-2">
                <Label>Paste Names (one per line)</Label>
                <Textarea 
                  rows={5} 
                  placeholder="John Doe&#10;Jane Smith&#10;..." 
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                />
                <Button variant="secondary" className="w-full" onClick={handleTextParse} disabled={!pastedText.trim()}>
                  Use Pasted Text
                </Button>
              </div>
            </CardContent>
          </>
        )}

        {step === 3 && (
          <>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" onClick={() => setStep(2)} className="-ml-2"><ArrowLeft className="h-4 w-4" /></Button>
                <div>
                  <CardTitle>Map Data Fields</CardTitle>
                  <CardDescription>Match your uploaded columns to the template variables.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col md:flex-row gap-8">
                {/* Field Mapping */}
                <div className="w-full md:w-1/3 space-y-4">
                  <div className="bg-primary/10 text-primary px-3 py-2 rounded-md text-sm font-medium mb-4">
                    {rawData.length} recipients detected
                  </div>
                  
                  {selectedTemplate?.fields.map(field => (
                    <div key={field.key} className="space-y-1">
                      <Label className="text-xs font-semibold">{field.label}</Label>
                      <Select 
                        value={fieldMapping[field.key] || ""} 
                        onValueChange={(val) => setFieldMapping({...fieldMapping, [field.key]: val})}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select column..." />
                        </SelectTrigger>
                        <SelectContent>
                          {columns.map(col => (
                            <SelectItem key={col} value={col}>{col}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
                
                {/* Live Preview */}
                <div className="w-full md:w-2/3">
                  <Label className="mb-2 block">Live Preview (Row 1)</Label>
                  <div className="border rounded-lg overflow-hidden bg-muted/30">
                    <canvas 
                      ref={previewCanvasRef} 
                      className="w-full h-auto"
                      style={{ maxWidth: '100%', display: 'block' }}
                    />
                  </div>
                </div>
              </div>
            </CardContent>
            <CardFooter className="justify-end border-t pt-6">
              <Button size="lg" onClick={generateCertificates} className="w-full sm:w-auto">
                <Wand2 className="mr-2 h-5 w-5" />
                Generate {rawData.length} Certificates
              </Button>
            </CardFooter>
          </>
        )}

        {step === 4 && (
          <CardContent className="py-16 flex flex-col items-center justify-center space-y-6 text-center">
            <Wand2 className="h-16 w-16 text-primary animate-pulse" />
            <div>
              <h2 className="text-2xl font-bold mb-2">Generating Certificates...</h2>
              <p className="text-muted-foreground">Please keep this window open while we process your batch.</p>
            </div>
            <div className="w-full max-w-md space-y-2">
              <Progress value={progress} className="h-3" />
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>{generatedCount} completed</span>
                <span>{progress}%</span>
              </div>
            </div>
          </CardContent>
        )}

        {step === 5 && (
          <CardContent className="py-12 flex flex-col items-center justify-center text-center space-y-6">
            <div className="bg-green-100 dark:bg-green-900/30 p-4 rounded-full">
              <CheckCircle2 className="h-16 w-16 text-green-600 dark:text-green-500" />
            </div>
            
            <div>
              <h2 className="text-3xl font-bold mb-2 text-foreground">Generation Complete!</h2>
              <p className="text-lg text-muted-foreground">Your batch has been successfully processed.</p>
            </div>

            <div className="bg-muted px-8 py-4 rounded-lg flex gap-8">
              <div className="text-center">
                <div className="text-3xl font-bold text-foreground">{generatedCount}</div>
                <div className="text-sm text-muted-foreground">Successful</div>
              </div>
              {failedCount > 0 && (
                <div className="text-center">
                  <div className="text-3xl font-bold text-destructive">{failedCount}</div>
                  <div className="text-sm text-muted-foreground">Failed</div>
                </div>
              )}
            </div>

            {downloadUrl && (
              <Button asChild size="lg" className="mt-4">
                <a href={downloadUrl} download>
                  <Download className="mr-2 h-5 w-5" />
                  Download ZIP Archive
                </a>
              </Button>
            )}

            <div className="flex gap-4 pt-8 border-t w-full justify-center">
              <Button variant="outline" onClick={() => {
                setStep(1); setRawData([]); setPastedText(""); setProgress(0);
              }}>
                Generate Another
              </Button>
              <Button variant="secondary" asChild>
                <Link href="/">Back to Dashboard</Link>
              </Button>
            </div>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
