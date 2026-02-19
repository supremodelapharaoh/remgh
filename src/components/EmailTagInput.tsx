import { useState, KeyboardEvent } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface EmailTagInputProps {
  emails: string[];
  onChange: (emails: string[]) => void;
  placeholder?: string;
  maxRecipients?: number;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function EmailTagInput({ emails, onChange, placeholder, maxRecipients }: EmailTagInputProps) {
  const [inputValue, setInputValue] = useState("");
  const [error, setError] = useState("");

  const atLimit = maxRecipients !== undefined && maxRecipients !== Infinity && emails.length >= maxRecipients;

  const addEmail = (raw: string) => {
    const email = raw.trim().toLowerCase();
    if (!email) return;
    if (!EMAIL_REGEX.test(email)) {
      setError(`Invalid email: ${email}`);
      return;
    }
    if (emails.includes(email)) {
      setError("Email already added");
      return;
    }
    if (atLimit) {
      setError(`Maximum ${maxRecipients} recipient(s) allowed on your plan.`);
      return;
    }
    setError("");
    onChange([...emails, email]);
    setInputValue("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === "," || e.key === "Tab") {
      e.preventDefault();
      addEmail(inputValue);
    }
    if (e.key === "Backspace" && !inputValue && emails.length > 0) {
      onChange(emails.slice(0, -1));
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const paste = e.clipboardData.getData("text");
    const parts = paste.split(/[,;\s\n]+/).filter(Boolean);
    const newEmails = [...emails];
    let hasError = false;
    for (const part of parts) {
      const email = part.trim().toLowerCase();
      if (maxRecipients !== undefined && maxRecipients !== Infinity && newEmails.length >= maxRecipients) {
        hasError = true;
        break;
      }
      if (EMAIL_REGEX.test(email) && !newEmails.includes(email)) {
        newEmails.push(email);
      } else if (!EMAIL_REGEX.test(email)) {
        hasError = true;
      }
    }
    onChange(newEmails);
    if (hasError) setError("Some emails were skipped (invalid or limit reached)");
    else setError("");
    setInputValue("");
  };

  const removeEmail = (email: string) => {
    onChange(emails.filter((e) => e !== email));
    setError("");
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5 rounded-md border border-input bg-background px-3 py-2 min-h-[44px] focus-within:ring-2 focus-within:ring-ring">
        {emails.map((email) => (
          <Badge key={email} variant="secondary" className="gap-1 text-xs">
            {email}
            <button
              type="button"
              onClick={() => removeEmail(email)}
              className="ml-0.5 rounded-full hover:bg-muted-foreground/20 p-0.5"
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
        {!atLimit && (
          <Input
            type="text"
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              setError("");
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onBlur={() => { if (inputValue) addEmail(inputValue); }}
            placeholder={emails.length === 0 ? (placeholder || "Add email addresses...") : ""}
            className="border-0 shadow-none focus-visible:ring-0 px-0 h-7 min-w-[180px] flex-1"
          />
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">
        {maxRecipients !== undefined && maxRecipients !== Infinity
          ? `Max ${maxRecipients} recipient(s) on your plan. `
          : ""}
        Recipients are always private (sent individually). Press Enter or comma to add.
      </p>
    </div>
  );
}
