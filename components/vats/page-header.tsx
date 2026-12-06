import { SidebarTrigger } from '@/components/ui/sidebar';
import { Separator } from '@/components/ui/separator';
import { TopActions } from '@/components/vats/top-actions';

export function PageHeader({ title, description, actions, crumb }: { title: string; description?: string; actions?: React.ReactNode; crumb?: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-6 border-b bg-background px-4 pt-3 pb-6 md:px-8">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-1 h-4" />
        <span className="truncate">{crumb ?? title}</span>
        <TopActions />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-[32px] leading-[1.15] font-semibold tracking-[-0.015em] md:text-[40px]">{title}</h1>
          {description && <p className="max-w-3xl text-base leading-normal text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
