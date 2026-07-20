import React from "react";
import { useParams, Link } from "wouter";
import { ShieldCheck, Calendar, Award } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Verify() {
  const params = useParams();
  const certId = params.certId;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full bg-white dark:bg-gray-900 shadow-xl rounded-2xl overflow-hidden border">
        <div className="bg-primary p-6 text-center text-primary-foreground">
          <ShieldCheck className="h-16 w-16 mx-auto mb-4 opacity-90" />
          <h1 className="text-2xl font-bold">Certificate Verification</h1>
          <p className="text-primary-foreground/80 mt-1 font-mono text-sm">{certId}</p>
        </div>
        
        <div className="p-8 space-y-6 text-center">
          <div className="inline-flex items-center justify-center p-3 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-500 rounded-full mb-2">
            <Award className="h-8 w-8" />
          </div>
          
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">Record Found</h2>
            <p className="text-muted-foreground text-sm">
              This certificate ID exists in our system, but detailed public verification is coming soon in a future update.
            </p>
          </div>

          <div className="pt-6 border-t">
            <p className="text-xs text-muted-foreground">
              Powered by CertiGen • Trust Infrastructure
            </p>
          </div>
        </div>
      </div>
      
      <Button variant="link" className="mt-8" asChild>
        <Link href="/">Go to CertiGen Dashboard</Link>
      </Button>
    </div>
  );
}
