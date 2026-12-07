'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Copy, KeyRound, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { RESOURCES, type Resource } from '@/lib/permissions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { addUser, deleteRole, removeUser, resetUserPassword, saveRole, setUserDisabled, setUserRole } from '@/lib/server/actions';

export type TeamUser = { id: string; email: string; name: string; role: string; disabled: boolean; lastLogin: string | null; twoFactor: boolean };
export type TeamRole = { id: string; name: string; description: string; permissions: Record<string, string[]>; builtIn: boolean; people: number };

/** Shows a temporary password once. */
function Secret({ value, onDone }: { value: string; onDone: () => void }) {
  return (
    <div className="grid gap-2 border p-3 text-sm">
      <span>Temporary password, shown once. Send it to them privately; they can change it under Account and security.</span>
      <code className="bg-muted p-2 font-mono break-all">{value}</code>
      <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(value).then(() => toast('Copied'))}><Copy /> Copy</Button><Button size="sm" variant="ghost" onClick={onDone}>Done</Button></div>
    </div>
  );
}

function AddPerson({ onPassword, roles }: { onPassword: (pw: string) => void; roles: TeamRole[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [email, setEmail] = useState(''), [name, setName] = useState(''), [role, setRole] = useState('member'), [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button className="justify-self-start"><UserPlus /> Add person</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Add a person</DialogTitle><DialogDescription>They sign in with their email and a temporary password you pass on.</DialogDescription></DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2"><Label htmlFor="ue">Email</Label><Input id="ue" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="grid gap-2"><Label htmlFor="un">Name</Label><Input id="un" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="grid gap-2"><Label>Role</Label><Select value={role} onValueChange={setRole}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{roles.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}{x.description ? `: ${x.description}` : ''}</SelectItem>)}</SelectContent></Select></div>
        </div>
        <DialogFooter><Button disabled={busy || !email.trim() || !name.trim()} onClick={async () => {
          setBusy(true); const r = await addUser({ email, name, role }); setBusy(false);
          if (!r.ok) { toast.error(r.error); return; }
          onPassword(String(r.data)); setOpen(false); setEmail(''); setName(''); router.refresh();
        }}>{busy ? 'Adding…' : 'Add'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RemovePerson({ user, onRemove }: { user: TeamUser; onRemove: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="icon-sm" variant="ghost" aria-label={`Remove ${user.name}`}><Trash2 /></Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Remove {user.name}?</DialogTitle><DialogDescription>They lose access immediately. Runs and rescores they started stay. To pause access instead, use Disable.</DialogDescription></DialogHeader>
        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={async () => { setBusy(true); await onRemove(); setBusy(false); setOpen(false); }}>{busy ? 'Removing…' : 'Remove'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Make or edit a role: tick what it may do, resource by resource. */
function RoleDialog({ role }: { role?: TeamRole }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [name, setName] = useState(role?.name ?? ''), [desc, setDesc] = useState(role?.description ?? '');
  const [perms, setPerms] = useState<Record<string, string[]>>(role?.permissions ?? { run: ['read'] });
  const toggle = (r: string, a: string, on: boolean) => setPerms((p) => ({ ...p, [r]: on ? [...(p[r] ?? []), a] : (p[r] ?? []).filter((x) => x !== a) }));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{role ? <Button size="icon-sm" variant="ghost" aria-label={`Edit role ${role.name}`}><Pencil /></Button> : <Button variant="outline" className="justify-self-start"><Plus /> New role</Button>}</DialogTrigger>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader><DialogTitle>{role ? `Edit ${role.name}` : 'New role'}</DialogTitle><DialogDescription>Changes apply to everyone with this role on their next page load.</DialogDescription></DialogHeader>
        <div className="grid max-h-[60vh] gap-4 overflow-y-auto pr-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2"><Label htmlFor="rn">Name</Label><Input id="rn" value={name} onChange={(e) => setName(e.target.value)} placeholder="QA engineer" /></div>
            <div className="grid gap-2"><Label htmlFor="rd">Description</Label><Input id="rd" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Runs tests, can't change connections" /></div>
          </div>
          <div className="grid border">
            {(Object.entries(RESOURCES) as [Resource, { label: string; actions: Record<string, string> }][]).map(([r, def]) => {
              const acts = Object.keys(def.actions), have = perms[r] ?? [];
              return (
                <div key={r} className="grid gap-2 border-b p-3 last:border-b-0 sm:grid-cols-[11rem_1fr]">
                  <label className="flex items-center gap-2 text-sm font-medium"><Checkbox checked={have.length === acts.length ? true : have.length ? 'indeterminate' : false} onCheckedChange={(v) => setPerms((p) => ({ ...p, [r]: v ? acts : [] }))} /> {def.label}</label>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5">{acts.map((a) => (
                    <label key={a} className="flex items-center gap-2 text-sm" title={def.actions[a]}><Checkbox checked={have.includes(a)} onCheckedChange={(v) => toggle(r, a, !!v)} /> {def.actions[a]}</label>
                  ))}</div>
                </div>
              );
            })}
          </div>
        </div>
        <DialogFooter><Button disabled={busy || !name.trim()} onClick={async () => {
          setBusy(true); const res = await saveRole({ id: role?.id, name, description: desc, permissions: perms }); setBusy(false);
          if (!res.ok) { toast.error(res.error); return; }
          toast.success(role ? 'Role saved' : 'Role created'); setOpen(false); router.refresh();
        }}>{busy ? 'Saving…' : role ? 'Save' : 'Create role'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RolesCard({ roles, canManage }: { roles: TeamRole[]; canManage: boolean }) {
  const router = useRouter();
  const count = (p: Record<string, string[]>) => Object.values(p).reduce((n, a) => n + a.length, 0);
  return (
    <Card>
      <CardHeader><CardTitle>Roles</CardTitle><CardDescription>What each role may do. Built-in roles are fixed; make your own for anything in between.</CardDescription></CardHeader>
      <CardContent className="grid gap-2">
        {roles.map((x) => (
          <div key={x.id} className="grid gap-1 border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="grid gap-0.5 text-sm">
              <span className="flex items-center gap-2 font-medium">{x.name}{x.builtIn && <Badge variant="secondary">built-in</Badge>}</span>
              <span className="text-muted-foreground">{x.description || `${count(x.permissions)} permissions`} · {x.people} {x.people === 1 ? 'person' : 'people'}</span>
            </div>
            {canManage && !x.builtIn && <div className="flex gap-1"><RoleDialog role={x} />
              <Button size="icon-sm" variant="ghost" aria-label={`Delete role ${x.name}`} onClick={async () => { if (!window.confirm(`Delete the role ${x.name}?`)) return; const res = await deleteRole(x.id); if (!res.ok) toast.error(res.error); else { toast.success('Role deleted'); router.refresh(); } }}><Trash2 /></Button></div>}
          </div>
        ))}
        {canManage && <RoleDialog />}
      </CardContent>
    </Card>
  );
}

export function TeamSettings({ users, roles, me, isAdmin }: { users: TeamUser[]; roles: TeamRole[]; me: string; isAdmin: boolean }) {
  const roleName = (id: string) => roles.find((x) => x.id === id)?.name ?? 'No role';
  const router = useRouter();
  const [pw, setPw] = useState<{ who: string; value: string } | null>(null);
  const act = async (p: Promise<{ ok: true; data?: unknown } | { ok: false; error: string }>, done: string) => { const r = await p; if (!r.ok) { toast.error(r.error); return null; } toast.success(done); router.refresh(); return r.data; };
  return (
    <div className="grid gap-4">
      <Card className="py-0">
        <CardHeader className="pt-6"><CardTitle>People</CardTitle><CardDescription>{isAdmin ? 'Roles decide what each person can change. Disabling or resetting a password signs them out everywhere.' : 'Only admins can add people or change roles.'}</CardDescription></CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader><TableRow><TableHead className="pl-6">Person</TableHead><TableHead>Role</TableHead><TableHead>Last sign-in</TableHead>{isAdmin && <TableHead />}</TableRow></TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id} className={u.disabled ? 'opacity-60' : undefined}>
                  <TableCell className="pl-6"><span className="grid"><span className="font-medium">{u.name}{u.id === me && <span className="font-normal text-muted-foreground"> (you)</span>}</span><span className="text-xs text-muted-foreground">{u.email}{u.twoFactor && ' · 2FA on'}</span></span></TableCell>
                  <TableCell>
                    {isAdmin && u.id !== me ? (
                      <Select value={u.role} onValueChange={(v) => void act(setUserRole(u.id, v), `${u.name} is now: ${roleName(v)}`)}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent>{roles.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select>
                    ) : <span className="flex items-center gap-2">{roleName(u.role)}{u.disabled && <Badge variant="secondary">disabled</Badge>}</span>}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{u.lastLogin ? new Date(u.lastLogin).toLocaleString() : 'never'}</TableCell>
                  {isAdmin && (
                    <TableCell className="pr-4 text-right whitespace-nowrap">
                      {u.id !== me && <>
                        <Button size="sm" variant="ghost" onClick={async () => { const p = await act(resetUserPassword(u.id), 'Password reset'); if (p) setPw({ who: u.name, value: String(p) }); }}><KeyRound /> Reset password</Button>
                        <Button size="sm" variant="ghost" onClick={() => void act(setUserDisabled(u.id, !u.disabled), u.disabled ? 'Enabled' : 'Disabled and signed out')}>{u.disabled ? 'Enable' : 'Disable'}</Button>
                        <RemovePerson user={u} onRemove={() => act(removeUser(u.id), 'Removed')} />
                      </>}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      {pw && <div className="grid gap-1"><span className="text-sm font-medium">{pw.who}</span><Secret value={pw.value} onDone={() => setPw(null)} /></div>}
      {isAdmin && <AddPerson roles={roles} onPassword={(value) => setPw({ who: 'New person', value })} />}
      <RolesCard roles={roles} canManage={isAdmin} />
    </div>
  );
}
