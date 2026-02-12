import { FileText } from "lucide-react";

export default function Templates() {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <FileText className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Templates</h1>
      </div>
      <p className="text-muted-foreground">Edit default email template with variables and preview — coming in Phase 2.</p>
    </div>
  );
}
