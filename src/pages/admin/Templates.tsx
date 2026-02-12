import { useState } from "react";
import { FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const DEFAULT_TEMPLATE = `<div style="font-family: 'Segoe UI', system-ui, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #ffffff; border-radius: 12px; border: 1px solid #e5e7eb;">
  <div style="text-align: center; margin-bottom: 24px;">
    <span style="font-size: 36px;">⏰</span>
  </div>
  <h1 style="color: #111827; font-size: 22px; margin: 0 0 12px; text-align: center;">{{title}}</h1>
  <p style="color: #374151; font-size: 16px; line-height: 1.6; margin: 0 0 20px; text-align: center;">
    {{message}}
  </p>
  <div style="background: #f3f4f6; border-radius: 8px; padding: 16px; margin: 20px 0;">
    <table style="width: 100%; font-size: 14px; color: #4b5563;">
      <tr><td style="padding: 4px 0; font-weight: 600;">Scheduled</td><td>{{scheduled}}</td></tr>
      <tr><td style="padding: 4px 0; font-weight: 600;">Priority</td><td>{{priority}}</td></tr>
      <tr><td style="padding: 4px 0; font-weight: 600;">Repeat</td><td>{{repeat}}</td></tr>
    </table>
  </div>
  <p style="color: #9ca3af; font-size: 12px; text-align: center; margin-top: 24px;">Sent by Email Reminder App</p>
</div>`;

const SAMPLE_DATA = {
  title: "Team Meeting Follow-up",
  message: "Don't forget to send the meeting notes to the team.",
  scheduled: "Wednesday, February 12, 2026 at 9:00 AM",
  priority: "Normal",
  repeat: "Weekly",
};

export default function Templates() {
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);

  const preview = template
    .replace("{{title}}", SAMPLE_DATA.title)
    .replace("{{message}}", SAMPLE_DATA.message)
    .replace("{{scheduled}}", SAMPLE_DATA.scheduled)
    .replace("{{priority}}", SAMPLE_DATA.priority)
    .replace("{{repeat}}", SAMPLE_DATA.repeat);

  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <FileText className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Templates</h1>
      </div>

      <Card className="max-w-4xl">
        <CardHeader>
          <CardTitle className="text-base">Email Template</CardTitle>
          <CardDescription>
            Edit the HTML email template. Available variables: {"{{title}}"}, {"{{message}}"}, {"{{scheduled}}"}, {"{{priority}}"}, {"{{repeat}}"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="edit">
            <TabsList className="mb-4">
              <TabsTrigger value="edit">Edit</TabsTrigger>
              <TabsTrigger value="preview">Preview</TabsTrigger>
            </TabsList>
            <TabsContent value="edit">
              <div className="space-y-2">
                <Label>HTML Template</Label>
                <Textarea
                  className="font-mono text-xs min-h-[400px]"
                  value={template}
                  onChange={(e) => setTemplate(e.target.value)}
                />
              </div>
            </TabsContent>
            <TabsContent value="preview">
              <div className="border rounded-lg p-4 bg-muted/30">
                <div dangerouslySetInnerHTML={{ __html: preview }} />
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
