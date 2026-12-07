import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** One block of settings: a heading, rows, and its actions (Save) at the bottom. */
export function Section({ title, description, footer, children, className }: { title: string; description?: React.ReactNode; footer?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <Card className={cn('gap-0 py-0', className)}>
      <CardHeader className="gap-1 border-b py-5"><CardTitle className="text-lg">{title}</CardTitle>{description && <CardDescription>{description}</CardDescription>}</CardHeader>
      {children && <CardContent className="divide-y px-0">{children}</CardContent>}
      {footer && <CardFooter className="gap-2 border-t py-4">{footer}</CardFooter>}
    </Card>
  );
}

/** A setting: what it is on the left, the control on the right (stacked on phones). */
export function Row({ label, hint, htmlFor, children }: { label: string; hint?: React.ReactNode; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-3 px-6 py-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-8">
      <div className="grid content-start gap-1">
        <label htmlFor={htmlFor} className="text-sm font-medium">{label}</label>
        {hint && <p className="text-sm leading-normal text-muted-foreground">{hint}</p>}
      </div>
      <div className="grid content-center gap-2">{children}</div>
    </div>
  );
}

/** Shown in place of a Save button when the role can only look. */
export const ReadOnlyNote = ({ need }: { need: string }) => <p className="text-sm text-muted-foreground">Read only. Changing this needs “{need}”.</p>;
