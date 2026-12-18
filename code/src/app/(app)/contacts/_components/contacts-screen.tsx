"use client";

import { cn } from "@/lib/utils";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2Icon,
  CircleAlertIcon,
  CircleCheckIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  TagIcon,
  Trash2Icon,
  UploadIcon,
  UserRoundIcon,
  UsersIcon,
} from "lucide-react";
import { toast } from "sonner";
import { LEADS_DESCRIPTION, LEADS_TITLE, LeadsTabs } from "@/components/saella/leads-tabs";
import { PageHeader } from "@/components/layout/page-header";
import { type DataTableColumn, revealOnRowHover } from "@/components/saella/data-table";
import { Hint } from "@/components/saella/hint";
import { FilterChips } from "@/components/saella/filter-popover";
import { UpdatedIndicator } from "@/components/saella/loading-status";
import { SectionLoadNote, SectionLoader, combineLoads, useSectionLoad } from "@/components/saella/section-loader";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { type Contact, contactKey, formatDate, getContacts } from "@/lib/mock/contacts";
import { rememberUpload } from "@/lib/mock/lead-agent";
import { LeadsAgentButton } from "@/components/features/leads-agent-button";
import { slowDelay, slowModeOf } from "@/lib/mock/delay";
import { ImportDialog } from "@/components/features/import-dialog";
import { type BookContact, addContact, deleteContact, editContact, invalidReason, isInvalid, useContactBook } from "./contact-book";
import { useFocusReturn } from "@/lib/use-focus-return";
import { ContactDialog } from "./contact-dialog";
import { type ActivityState, ContactSheet } from "./contact-sheet";
import { CONTACT_SKELETON_ROWS, contactSkeletonCell } from "./contacts-skeleton";
import { ContactsBulkBar } from "./contacts-bulk";
import { ContactsTableView, useContactsTable } from "./contacts-table";
import { InvalidBadge } from "./email-safety";
import {
  ContactFiltersPopover,
  NO_CONTACT_FILTERS,
  type ContactFilters,
  activeChips,
  filtersFromParams,
  filtersToParams,
  matchesFilters,
} from "./contact-filters";

// Self-upload (PRD Contacts "Self-upload", live app /dashboard/email/contacts "Individuals"): the workspace's own
// contact book, grouped by tag, no named lists (decisions.md "Leads › Contacts").
// - Search: one box over first/last name, email, company, position and tags (AC-CON-L-01; tags added).
// - Filter popover: tags (several; a contact must carry all of them), email status, last sent, company. Tags come
//   from the whole book, case-insensitive and sorted (CON-SEQ-002). A tag chip in a row filters by it (live app).
//   ?tag=a&tag=b&status=invalid&sent=7d&company=... on load; &match=any keeps contacts carrying any of the tags (a
//   batch's audience, linked from its report's "Sent to").
// - Add / edit (AC-CON-M-01..03), delete with confirmation (AC-CON-D-01/02), Excel/CSV upload with review
//   (AC-CON-I-01..04), profile in a Sheet with the email activity (decisions.md).
// - Email status Valid / Invalid with reason, only Invalid shown (live app contact-status.ts, DESIGN.md §2).
// Preview: ?state=loading | empty | error; ?import=review | done; ?contact=<id> (&activity=loading | empty | error).
// Loading (PATTERNS.md §9.17): header, tabs, search and buttons render at once; the count and tags load first, the
// table on its own. ?slow=1 simulates a large book (count 1.5s, table 8s); ?slow=fail fails the table once.
// Layout from Studio Admin /dashboard/users: one Card; header = title + count, search and Filter; filter chips; the
// table flush in the card with numbered paging. Add / Upload in the page header.
// Agent (PATTERNS 9.20): "Run with agent" at the end of the tab row opens the agent dock with a new chat about this tab
// (LeadsAgentButton); "Clean this upload" there checks the contacts of this session's last upload (rememberUpload,
// set when an import finishes) and proposes the fixes as a card in the chat, with Apply and Undo.

/** 50 a page, no Rows per page. */
const PAGE_SIZES = [50];
// Column icons as on Find companies (Studio Admin products header).
const HEADER_ICONS = { name: UserRoundIcon, company: Building2Icon, status: CircleCheckIcon, tags: TagIcon, lastSent: SendIcon };

export function ContactsScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const previewState = params.get("state");
  const book = useContactBook();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<ContactFilters>(() => filtersFromParams(params));
  const importPreview = (["review", "done"] as const).find((s) => s === params.get("import"));
  const [importing, setImporting] = useState(false);
  // A preview-opened dialog opens a tick after load: opened during hydration, Radix marks the still-hydrating
  // agent launcher aria-hidden and React reports a hydration mismatch.
  useEffect(() => {
    if (!importPreview) return;
    const t = window.setTimeout(() => setImporting(true), 0);
    return () => window.clearTimeout(t);
  }, [importPreview]);
  // The book as it was when the upload opened: what the import then adds or updates is "this upload".
  const beforeUpload = useRef<ReadonlySet<Contact>>(new Set());
  useEffect(() => {
    if (importing) beforeUpload.current = new Set(getContacts());
  }, [importing]);
  const [editing, setEditing] = useState<BookContact | "new" | null>(null);
  // ?open=upload | add: the Leads header's Upload contacts / Add contact, clicked on another Leads tab (designer
  // 2026-12-01), open their dialog here; a tick after load, as the preview above, then the param goes.
  const openAsk = params.get("open");
  useEffect(() => {
    if (openAsk !== "upload" && openAsk !== "add") return;
    const t = window.setTimeout(() => {
      if (openAsk === "upload") setImporting(true);
      else setEditing("new");
      router.replace("/contacts", { scroll: false });
    }, 0);
    return () => window.clearTimeout(t);
  }, [openAsk, router]);
  const [toDelete, setToDelete] = useState<BookContact | null>(null);
  // The deleted row's menu is gone.
  const deleteFocus = useFocusReturn(() => document.querySelector<HTMLElement>("#page-content input[type=search]"));
  const [viewingId, setViewingId] = useState<string | null>(params.get("contact"));
  const activityState = (["loading", "empty", "error"] as const).find((s) => s === params.get("activity")) as ActivityState | undefined;

  const all = useMemo(() => (previewState === "empty" ? [] : book.contacts), [book, previewState]);

  // The count and tags are one quick query; the rows are the slow one (PATTERNS.md §9.17).
  const slow = slowModeOf(params.get("slow"));
  const forceLoading = previewState === "loading";
  const summaryLoad = useSectionLoad("contacts:summary", { delayMs: slowDelay(slow, "quick"), forceLoading });
  const summaryReady = summaryLoad.status === "ready";
  const tableLoad = useSectionLoad("contacts:table", {
    delayMs: slowDelay(slow, "table"),
    fail: slow === "fail" ? "error" : undefined,
    forceLoading,
    // Rows arrive page by page, so the note counts them: "Loading · 1,500 of 4,675" (PATTERNS.md §9.17).
    total: summaryReady ? { count: all.length, unit: "contacts" } : undefined,
  });
  const viewing = all.find((c) => c.id === viewingId) ?? null;

  // Filters live in the URL so the agent and notifications can link to a filtered book (PATTERNS.md §9.1).
  const applyFilters = (next: ContactFilters) => {
    setFilters(next);
    const q = filtersToParams(next);
    router.replace(q.size ? `/contacts?${q}` : "/contacts", { scroll: false });
  };
  const addTag = (t: string) =>
    !filters.tags.some((x) => x.toLowerCase() === t.toLowerCase()) && applyFilters({ ...filters, tags: [...filters.tags, t] });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter(
      (c) =>
        (!q ||
          [`${c.firstName} ${c.lastName}`, c.email, c.company, c.position ?? "", ...c.tags].some((f) =>
            f.toLowerCase().includes(q)
          )) &&
        matchesFilters(c, filters)
    );
  }, [all, filters, query]);

  const columns: DataTableColumn<BookContact>[] = [
    {
      id: "name",
      header: "Contact",
      accessorFn: (c) => `${c.firstName} ${c.lastName}`.trim() || c.email,
      cell: ({ row: { original: c } }) => {
        const name = `${c.firstName} ${c.lastName}`.trim();
        return (
          // Name, then the email: two lines like Find companies' name + location, no avatar. Cut text keeps title=
          // (PATTERNS 9.13).
          <div className="flex min-w-0 max-w-48 flex-col gap-0.5 min-[1440px]:max-w-56">
            <Button
              variant="link"
              className="h-auto max-w-full justify-start border-0 p-0 font-medium text-foreground hover:no-underline"
              onClick={() => setViewingId(c.id)}
            >
              <span className="truncate">{name || c.email}</span>
            </Button>
            {name && (
              <span className="truncate text-sm text-muted-foreground" title={c.email}>
                {c.email}
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "company",
      header: "Company",
      accessorFn: (c) => c.company,
      cell: ({ row: { original: c } }) => (
        <div className="flex min-w-0 max-w-40 flex-col gap-0.5 min-[1440px]:max-w-48">
          <span className="truncate">{c.company}</span>
          {c.position && <span className="truncate text-sm text-muted-foreground">{c.position}</span>}
        </div>
      ),
    },
    {
      id: "status",
      header: "Email status",
      accessorFn: (c) => (isInvalid(c) ? 0 : 1),
      // Only Invalid carries a badge: a label only when the status differs from normal (DESIGN.md §2).
      cell: ({ row: { original: c } }) =>
        isInvalid(c) ? (
          <Hint label={invalidReason(c)}>
            <InvalidBadge tabIndex={0} />
          </Hint>
        ) : null,
    },
    {
      id: "tags",
      header: "Tags",
      enableSorting: false,
      cell: ({ row: { original: c } }) => {
        // One line (DESIGN.md §2: two text lines per row at most): two tags, the rest behind "+N". Tags being filtered
        // on come first and in the brand tint (a "vip" filter must show "vip", not hide it in +N).
        const picked = new Set(filters.tags.map((t) => t.toLowerCase()));
        const isPicked = (t: string) => picked.has(t.toLowerCase());
        const tags = [...c.tags.filter(isPicked), ...c.tags.filter((t) => !isPicked(t))];
        return (
        <div className="flex items-center gap-1">
          {/* Below 1440 (1280–1366 laptops) one tag + "+N", so the table fits without sideways scroll. */}
          {tags.slice(0, 2).map((t, i) => (
            <Hint key={t} label={`Show contacts tagged “${t}”`}>
              <Badge variant={isPicked(t) ? "brand" : "secondary"} className={cn(i === 1 && "max-[1439px]:hidden")} asChild>
                <Link
                  href={`/contacts?tag=${encodeURIComponent(t)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    addTag(t);
                  }}
                >
                  {t}
                </Link>
              </Badge>
            </Hint>
          ))}
          {tags.length > 1 && (
            <Hint label={tags.slice(1).join(", ")}>
              <Badge variant="outline" tabIndex={0} className="tabular-nums min-[1440px]:hidden">
                +{tags.length - 1}
              </Badge>
            </Hint>
          )}
          {tags.length > 2 && (
            <Hint label={tags.slice(2).join(", ")}>
              <Badge variant="outline" tabIndex={0} className="tabular-nums max-[1439px]:hidden">
                +{tags.length - 2}
              </Badge>
            </Hint>
          )}
        </div>
        );
      },
    },
    {
      id: "lastSent",
      header: "Last sent",
      accessorFn: (c) => c.lastSent?.on ?? "",
      cell: ({ row: { original: c } }) =>
        c.lastSent ? (
          <Hint label={c.lastSent.template}>
            <span tabIndex={0}>{formatDate(c.lastSent.on)}</span>
          </Hint>
        ) : null,
    },
    {
      id: "actions",
      enableSorting: false,
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row: { original: c } }) => (
        // Same "…" as the app's other row menus (Studio Admin products-columns): centred, ghost, revealOnRowHover.
        <div className="flex justify-center">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className={revealOnRowHover} aria-label={`Actions for ${c.email}`}>
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuGroup>
                <DropdownMenuItem onSelect={() => setViewingId(c.id)}>
                  <UserRoundIcon />
                  View profile
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setEditing(c)}>
                  <PencilIcon />
                  Edit
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(c)}>
                  <Trash2Icon />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const table = useContactsTable({ data: rows, columns, getRowId: (c) => c.id, pageSizeOptions: PAGE_SIZES, selectable: true });
  const selectedIds = table.state.rowSelection as Record<string, boolean>;
  const selected = rows.filter((c) => selectedIds[c.id]);

  const chips = activeChips(filters);
  const addButton = (
    <Button size="sm" variant="outline" onClick={() => setEditing("new")}>
      <PlusIcon data-icon="inline-start" />
      Add contact
    </Button>
  );
  const uploadButton = (
    <Button size="sm" onClick={() => setImporting(true)}>
      <UploadIcon data-icon="inline-start" />
      Upload contacts
    </Button>
  );

  return (
    // Full height like Find companies (companies-screen.tsx); only the table scrolls.
    <div className="-mb-8 flex h-[calc(100svh-8rem)] min-h-[35rem] flex-col gap-4 md:gap-6">
      {/* An empty book shows the main actions in its empty state instead, so the page keeps one solid button. */}
      <PageHeader
        title={LEADS_TITLE}
        description={LEADS_DESCRIPTION}
        actions={
          !(summaryReady && all.length === 0) && (
            <>
              {addButton}
              {uploadButton}
            </>
          )
        }
      />
      {/* The agent button sits at the end of the tab row on all three Leads tabs, apart from Add / Upload. */}
      <LeadsTabs action={<LeadsAgentButton context={{ tab: "upload", selected: [], listed: [] }} />} />

      {previewState === "error" ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Contacts didn&apos;t load</AlertTitle>
          <AlertDescription>Check your connection and try again. Your contacts are safe.</AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" onClick={() => router.replace("/contacts")}>
              Retry
            </Button>
          </AlertAction>
        </Alert>
      ) : summaryReady && all.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersIcon />
            </EmptyMedia>
            <EmptyTitle>No contacts yet</EmptyTitle>
            <EmptyDescription>Upload an Excel or CSV file of people you already know, or add them one by one.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center">
            {addButton}
            {uploadButton}
          </EmptyContent>
        </Empty>
      ) : (
        <Card className="min-h-0 flex-1 gap-0 pb-0">
          <CardHeader className="border-b has-data-[slot=card-action]:grid-cols-1 md:has-data-[slot=card-action]:grid-cols-[1fr_auto]">
            {/* No count here: the table's footer says it. */}
            <CardTitle className="text-xl leading-none">Self-upload</CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-x-2 tabular-nums empty:hidden">
              <UpdatedIndicator {...combineLoads([summaryLoad, tableLoad])} />
            </CardDescription>
            <CardAction className="col-start-1 row-start-auto flex w-full flex-wrap justify-start gap-2 justify-self-stretch md:col-start-2 md:row-span-2 md:row-start-1 md:w-auto md:flex-nowrap md:justify-end md:justify-self-end">
              {/* The table's note sits here: its sticky header row covers the table's own corner (PATTERNS.md §9.17). */}
              <SectionLoadNote load={tableLoad} label="Contacts table" className="mr-1 self-center" />
              <InputGroup className="h-7 w-full md:w-64">
                <InputGroupAddon align="inline-start">
                  <SearchIcon className="size-3.5" />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  className="h-7"
                  aria-label="Search name, email, company, position, tag"
                  placeholder="Name, email, company, tag"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </InputGroup>
              {/* Next to search, as on Find companies. Disabled while the tags load (PATTERNS.md 9.17). */}
              <ContactFiltersPopover
                contacts={all}
                tags={book.tags}
                value={filters}
                onChange={applyFilters}
                disabled={!summaryReady}
              />
            </CardAction>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col px-0">
            <FilterChips
              className="shrink-0 border-b px-4 py-3"
              chips={chips.map((chip) => ({ ...chip, onRemove: () => applyFilters(chip.remove) }))}
              onClearAll={() => applyFilters(NO_CONTACT_FILTERS)}
            />
            <SectionLoader
              load={tableLoad}
              label="Contacts table"
              note="placed"
              className="flex min-h-0 flex-1 flex-col"
              errorTitle="Contacts didn't load"
              alertClassName="m-4 w-auto"
              skeleton={
                <ContactsTableView
                  table={table}
                  label="Contacts"
                  headerIcons={HEADER_ICONS}
                  loading
                  skeletonCell={contactSkeletonCell}
                  skeletonRows={CONTACT_SKELETON_ROWS}
                />
              }
            >
            <ContactsTableView
              table={table}
              label="Contacts"
              headerIcons={HEADER_ICONS}
              onRowClick={(c) => setViewingId(c.id)}
              activeRowId={viewingId}
              emptyState={
                <Empty className="py-10">
                  <EmptyHeader>
                    <EmptyTitle>No contacts match</EmptyTitle>
                    <EmptyDescription>Try another tag or search term.</EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setQuery("");
                        applyFilters(NO_CONTACT_FILTERS);
                      }}
                    >
                      Clear filters
                    </Button>
                  </EmptyContent>
                </Empty>
              }
            />
            </SectionLoader>
          </CardContent>
        </Card>
      )}
      {/* Bulk actions float under the card, as on Find companies (PATTERNS 9.1). */}
      {selected.length > 0 && (
        <ContactsBulkBar selected={selected} bookTags={book.tags} onClear={() => table.resetRowSelection()} />
      )}

      <ImportDialog
        open={importing}
        onOpenChange={setImporting}
        preview={importPreview}
        // The dialog ends on its own result screen (R9), so no toast here; "View contacts" filters by the upload's tags.
        // What the import added or updated is the upload the agent's "Clean this upload" checks.
        onImported={() => {
          const ids = getContacts()
            .filter((c) => !beforeUpload.current.has(c))
            .map((c) => c.id);
          rememberUpload(ids);
        }}
        onViewContacts={(t) => {
          setQuery("");
          applyFilters({ ...NO_CONTACT_FILTERS, tags: t });
        }}
      />
      <ContactSheet
        contact={viewing}
        activityState={activityState}
        onOpenChange={(o) => !o && setViewingId(null)}
        onEdit={(c) => {
          setViewingId(null);
          setEditing(all.find((x) => x.id === c.id) ?? null);
        }}
        onRetry={() => router.replace(`/contacts?contact=${viewingId ?? ""}`)}
      />
      <ContactDialog
        open={editing !== null}
        contact={editing && editing !== "new" ? editing : undefined}
        tagSuggestions={book.tags}
        // Edit can't turn a contact into another one already saved (email + company is unique, BR-RULE-CON-05; the
        // live app refuses the save): the form shows a field error instead of creating a duplicate.
        takenBy={(draft) =>
          editing && editing !== "new" ? book.contacts.find((c) => c.id !== editing.id && contactKey(c) === contactKey(draft)) : undefined
        }
        onOpenChange={(o) => !o && setEditing(null)}
        onSave={(draft) => {
          if (editing && editing !== "new") {
            editContact(editing, draft);
            toast.success("Contact saved");
          } else {
            const outcome = addContact(book.contacts, draft);
            toast.success(
              outcome === "added" ? "Contact added" : "Contact updated",
              outcome === "added" ? undefined : { description: "This email was already saved for the same company." }
            );
          }
          setEditing(null);
        }}
      />
      <AlertDialog open={toDelete !== null} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent {...deleteFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {toDelete?.email}?</AlertDialogTitle>
            <AlertDialogDescription>
              Past sends and reports are kept. If you upload this person again later, they come back as a new contact.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!toDelete) return;
                deleteContact(toDelete);
                if (viewingId === toDelete.id) setViewingId(null);
                toast.success("Contact deleted");
                setToDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
