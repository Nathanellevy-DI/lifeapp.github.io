import React, { useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  Copy,
  Download,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  Pin,
  Radio,
  Search,
  Send,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import type { DuoLayoutState } from '../../hooks/useDuoLayout';
import {
  buildContactVCard,
  normalizePhoneForWhatsApp,
  type AppStore,
} from '../../store/useAppStore';
import { FONT_MONO, FONT_SANS, RADII } from '../../theme/tokens';
import {
  CONTACT_STATUSES,
  type ArmyContact,
  type ContactStatus,
  type InteractionType,
} from '../../types/models';
import { ContactFormModal, type ContactFormValues } from './ContactFormModal';

type RosterFilter = 'All' | 'Pinned' | 'Follow-up' | ContactStatus;

interface ArmyCrmModuleProps {
  store: AppStore;
  layout: DuoLayoutState;
  embeddedCompact?: boolean;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDateShort(iso: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function formatFollowUpLabel(dateStr: string): {
  label: string;
  isUrgent: boolean;
} {
  if (!dateStr) return { label: '', isUrgent: false };
  const today = getTodayIso();
  if (dateStr < today) return { label: `Overdue · ${dateStr}`, isUrgent: true };
  if (dateStr === today) return { label: 'Follow up today', isUrgent: true };
  return { label: `Follow up ${dateStr}`, isUrgent: false };
}

function addDaysToToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export const ArmyCrmModule: React.FC<ArmyCrmModuleProps> = ({
  store,
  layout,
  embeddedCompact = false,
}) => {
  const { theme } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<RosterFilter>('All');
  const [selectedId, setSelectedId] = useState<string | null>(
    store.contacts[0]?.id ?? null,
  );
  const [compactDetailOpen, setCompactDetailOpen] = useState(false);

  // Add / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<ArmyContact | null>(null);

  // Interaction composer state
  const [logType, setLogType] = useState<InteractionType>('call');
  const [logText, setLogText] = useState('');

  // Subtle confirmation state
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const todayIso = getTodayIso();

  const dueFollowUpCount = useMemo(
    () =>
      store.contacts.filter((c) => !!c.followUpDate && c.followUpDate <= todayIso)
        .length,
    [store.contacts, todayIso],
  );

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.contacts
      .filter((c) => {
        if (filter === 'Pinned' && !c.pinned) return false;
        if (filter === 'Follow-up' && !c.followUpDate) return false;
        if (
          filter !== 'All' &&
          filter !== 'Pinned' &&
          filter !== 'Follow-up' &&
          c.status !== filter
        ) {
          return false;
        }
        if (!q) return true;
        const haystack = [
          c.fullName,
          c.rank,
          c.unit,
          c.role,
          c.baseLocation,
          c.phone,
          c.callsign,
          c.status,
          c.notes,
          ...c.tags,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        const aDue = !!a.followUpDate && a.followUpDate <= todayIso;
        const bDue = !!b.followUpDate && b.followUpDate <= todayIso;
        if (aDue !== bDue) return aDue ? -1 : 1;
        return a.fullName.localeCompare(b.fullName);
      });
  }, [store.contacts, searchQuery, filter, todayIso]);

  const activeContact = useMemo(() => {
    if (selectedId) {
      const match = store.contacts.find((c) => c.id === selectedId);
      if (match) return match;
    }
    return filteredContacts[0] ?? store.contacts[0] ?? null;
  }, [selectedId, store.contacts, filteredContacts]);

  const useSplitView = layout.isDualPane && !embeddedCompact;

  const handleOpenAdd = () => {
    setEditingContact(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (contact: ArmyContact) => {
    setEditingContact(contact);
    setFormOpen(true);
  };

  const handleSaveForm = (values: ContactFormValues) => {
    if (editingContact) {
      store.updateContact(editingContact.id, values);
      setSelectedId(editingContact.id);
    } else {
      const newId = store.addContact(values);
      setSelectedId(newId);
      if (!useSplitView) setCompactDetailOpen(true);
    }
    setFormOpen(false);
    setEditingContact(null);
  };

  const handleDeleteContact = (contact: ArmyContact) => {
    store.deleteContact(contact.id);
    if (selectedId === contact.id) {
      setSelectedId(null);
    }
    setCompactDetailOpen(false);
  };

  const handleLogInteraction = () => {
    if (!activeContact || !logText.trim()) return;
    store.addContactInteraction(activeContact.id, {
      type: logType,
      summary: logText.trim(),
    });
    setLogText('');
  };

  const handleCall = (phone: string) => {
    const clean = phone.replace(/[^\d+]/g, '');
    if (clean) void Linking.openURL(`tel:${clean}`);
  };

  const handleSms = (phone: string) => {
    const clean = phone.replace(/[^\d+]/g, '');
    if (clean) void Linking.openURL(`sms:${clean}`);
  };

  const handleWhatsApp = (phone: string) => {
    const normalized = normalizePhoneForWhatsApp(phone);
    if (normalized) void Linking.openURL(`https://wa.me/${normalized}`);
  };

  const handleCopyPhone = async (contact: ArmyContact) => {
    if (!contact.phone || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(contact.phone);
      setCopiedId(contact.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExportVCard = (contact: ArmyContact) => {
    const vcf = buildContactVCard(contact);
    const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${contact.fullName.replace(/\s+/g, '_')}.vcf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // --- Shared Sub-renderers ---
  const renderRosterPane = () => {
    const filters: RosterFilter[] = [
      'All',
      'Pinned',
      'Follow-up',
      ...CONTACT_STATUSES,
    ];

    return (
      <View style={styles.rosterContainer}>
        {/* Header */}
        <View style={styles.rosterHeader}>
          <View>
            <Text
              role="heading"
              style={[
                embeddedCompact ? styles.splitPaneHeading : styles.pageTitle,
                { color: theme.ink },
              ]}
            >
              Army CRM
            </Text>
            <Text style={[styles.subtitle, { color: theme.inkSecondary }]}>
              {store.contacts.length} contacts
              {dueFollowUpCount > 0 ? ` · ${dueFollowUpCount} due` : ''}
            </Text>
          </View>
          <Pressable
            nativeID="crm-add-contact-btn"
            onPress={handleOpenAdd}
            style={({ pressed }) => [
              styles.addPrimaryBtn,
              {
                backgroundColor: theme.accent,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <UserPlus size={14} color={theme.accentInk} strokeWidth={2.1} />
            <Text style={[styles.addPrimaryText, { color: theme.accentInk }]}>
              Add
            </Text>
          </Pressable>
        </View>

        {/* Search */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Search size={15} color={theme.inkMuted} strokeWidth={1.9} />
          <TextInput
            nativeID="crm-search-input"
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search name, rank, unit, base..."
            placeholderTextColor={theme.inkMuted}
            dir="auto"
            style={[styles.searchInput, { color: theme.ink }]}
          />
          {!!searchQuery && (
            <Pressable onPress={() => setSearchQuery('')} style={styles.clearBtn}>
              <X size={14} color={theme.inkMuted} strokeWidth={2} />
            </Pressable>
          )}
        </View>

        {/* Filter strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: 0 }}
          contentContainerStyle={styles.filterStrip}
        >
          {filters.map((f) => {
            const active = filter === f;
            const highlightDue = f === 'Follow-up' && dueFollowUpCount > 0;
            return (
              <Pressable
                key={f}
                nativeID={`crm-filter-${f.toLowerCase()}`}
                onPress={() => setFilter(f)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active
                      ? theme.ink
                      : highlightDue
                        ? theme.amberSoft
                        : theme.surface,
                    borderColor: active
                      ? theme.ink
                      : highlightDue
                        ? theme.amber
                        : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    {
                      color: active
                        ? theme.bg
                        : highlightDue
                          ? theme.amberText
                          : theme.inkSecondary,
                    },
                  ]}
                >
                  {f}
                  {highlightDue ? ` (${dueFollowUpCount})` : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Contact list */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.rosterListContent}
          keyboardShouldPersistTaps="handled"
        >
          {filteredContacts.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.emptyTitle, { color: theme.ink }]}>
                No contacts match
              </Text>
              <Text style={[styles.emptySub, { color: theme.inkSecondary }]}>
                Adjust your filter or add a new unit contact.
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.rosterCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {filteredContacts.map((contact, idx) => {
                const selected = useSplitView && activeContact?.id === contact.id;
                const followInfo = formatFollowUpLabel(contact.followUpDate);
                const isLast = idx === filteredContacts.length - 1;

                return (
                  <Pressable
                    key={contact.id}
                    nativeID={`crm-contact-row-${contact.id}`}
                    onPress={() => {
                      setSelectedId(contact.id);
                      if (!useSplitView) setCompactDetailOpen(true);
                    }}
                    style={({ pressed }) => [
                      styles.contactRow,
                      {
                        backgroundColor: selected
                          ? theme.accentSoft
                          : 'transparent',
                        borderBottomColor: isLast ? 'transparent' : theme.border,
                        borderBottomWidth: isLast ? 0 : 1,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.avatar,
                        {
                          backgroundColor: selected
                            ? theme.accent
                            : theme.surfaceSubtle,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.avatarText,
                          { color: selected ? theme.accentInk : theme.ink },
                        ]}
                      >
                        {getInitials(contact.fullName)}
                      </Text>
                    </View>

                    <View style={styles.contactRowMeta}>
                      <View style={styles.contactNameLine}>
                        {!!contact.rank && (
                          <Text
                            style={[
                              styles.rankInline,
                              {
                                color: selected
                                  ? theme.accentText
                                  : theme.inkSecondary,
                              },
                            ]}
                          >
                            {contact.rank}
                          </Text>
                        )}
                        <Text
                          dir="auto"
                          numberOfLines={1}
                          style={[styles.contactName, { color: theme.ink }]}
                        >
                          {contact.fullName}
                        </Text>
                        {contact.pinned && (
                          <Pin
                            size={11}
                            color={theme.accentText}
                            strokeWidth={2.2}
                          />
                        )}
                      </View>

                      <Text
                        dir="auto"
                        numberOfLines={1}
                        style={[styles.contactSub, { color: theme.inkSecondary }]}
                      >
                        {[contact.role, contact.unit].filter(Boolean).join(' · ') ||
                          contact.phone ||
                          contact.status}
                      </Text>

                      <View style={styles.contactMetaTags}>
                        <View
                          style={[
                            styles.statusTag,
                            { backgroundColor: theme.badgeNeutralBg },
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusTagText,
                              { color: theme.badgeNeutralText },
                            ]}
                          >
                            {contact.status}
                          </Text>
                        </View>
                        {!!followInfo.label && (
                          <Text
                            style={[
                              styles.followUpMini,
                              {
                                color: followInfo.isUrgent
                                  ? theme.amberText
                                  : theme.inkMuted,
                              },
                            ]}
                          >
                            {followInfo.label}
                          </Text>
                        )}
                      </View>
                    </View>

                    {!useSplitView && !!contact.phone && (
                      <Pressable
                        accessibilityLabel={`Call ${contact.fullName}`}
                        onPress={(e: unknown) => {
                          if (
                            e &&
                            typeof (e as { stopPropagation?: () => void })
                              .stopPropagation === 'function'
                          ) {
                            (e as { stopPropagation: () => void }).stopPropagation();
                          }
                          handleCall(contact.phone);
                        }}
                        style={({ pressed }) => [
                          styles.quickCallBtn,
                          {
                            backgroundColor: theme.accentSoft,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                      >
                        <Phone
                          size={15}
                          color={theme.accentText}
                          strokeWidth={2}
                        />
                      </Pressable>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      </View>
    );
  };

  const renderDossierPane = (showBackButton: boolean) => {
    if (!activeContact) {
      return (
        <View style={styles.emptyDossier}>
          <Shield size={28} color={theme.inkMuted} strokeWidth={1.6} />
          <Text style={[styles.emptyTitle, { color: theme.ink }]}>
            Select a contact
          </Text>
          <Text style={[styles.emptySub, { color: theme.inkSecondary }]}>
            Choose someone from the roster or add a new army contact to view
            their dossier and interaction history.
          </Text>
        </View>
      );
    }

    const followInfo = formatFollowUpLabel(activeContact.followUpDate);

    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.bg }}
        contentContainerStyle={styles.dossierScrollPad}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top bar */}
        <View style={styles.dossierTopBar}>
          {showBackButton ? (
            <Pressable
              nativeID="crm-back-to-roster-btn"
              onPress={() => setCompactDetailOpen(false)}
              style={({ pressed }) => [
                styles.backBtn,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <ArrowLeft size={16} color={theme.accentText} strokeWidth={2.2} />
              <Text style={[styles.backBtnText, { color: theme.accentText }]}>
                Roster
              </Text>
            </Pressable>
          ) : (
            <View
              style={[
                styles.statusBadgeLarge,
                { backgroundColor: theme.badgeNeutralBg },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeLargeText,
                  { color: theme.badgeNeutralText },
                ]}
              >
                {activeContact.status}
              </Text>
            </View>
          )}

          <View style={styles.dossierTopActions}>
            <Pressable
              accessibilityLabel="Toggle pin"
              onPress={() => store.togglePinContact(activeContact.id)}
              style={({ pressed }) => [
                styles.iconActionBtn,
                {
                  backgroundColor: activeContact.pinned
                    ? theme.accentSoft
                    : theme.surface,
                  borderColor: activeContact.pinned
                    ? theme.accent
                    : theme.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Pin
                size={15}
                color={
                  activeContact.pinned ? theme.accentText : theme.inkSecondary
                }
                strokeWidth={1.9}
              />
            </Pressable>

            <Pressable
              accessibilityLabel="Export vCard"
              onPress={() => handleExportVCard(activeContact)}
              style={({ pressed }) => [
                styles.iconActionBtn,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Download size={15} color={theme.inkSecondary} strokeWidth={1.9} />
            </Pressable>

            <Pressable
              nativeID="crm-edit-contact-btn"
              accessibilityLabel="Edit contact"
              onPress={() => handleOpenEdit(activeContact)}
              style={({ pressed }) => [
                styles.iconActionBtn,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Pencil size={15} color={theme.inkSecondary} strokeWidth={1.9} />
            </Pressable>

            <Pressable
              accessibilityLabel="Delete contact"
              onPress={() => handleDeleteContact(activeContact)}
              style={({ pressed }) => [
                styles.iconActionBtn,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Trash2 size={15} color={theme.danger} strokeWidth={1.9} />
            </Pressable>
          </View>
        </View>

        {/* Identity Card */}
        <View
          style={[
            styles.dossierIdentityCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.identityHeader}>
            <View
              style={[
                styles.dossierAvatar,
                { backgroundColor: theme.accentSoft },
              ]}
            >
              <Text
                style={[styles.dossierAvatarText, { color: theme.accentText }]}
              >
                {getInitials(activeContact.fullName)}
              </Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={styles.identityNameRow}>
                {!!activeContact.rank && (
                  <View
                    style={[
                      styles.rankChip,
                      { backgroundColor: theme.accent },
                    ]}
                  >
                    <Text
                      style={[styles.rankChipText, { color: theme.accentInk }]}
                    >
                      {activeContact.rank}
                    </Text>
                  </View>
                )}
                <Text
                  dir="auto"
                  style={[styles.dossierName, { color: theme.ink }]}
                >
                  {activeContact.fullName}
                </Text>
              </View>
              {!!activeContact.role && (
                <Text
                  dir="auto"
                  style={[styles.dossierRole, { color: theme.inkSecondary }]}
                >
                  {activeContact.role}
                </Text>
              )}
              {!!activeContact.unit && (
                <Text
                  dir="auto"
                  style={[styles.dossierUnit, { color: theme.inkMuted }]}
                >
                  {activeContact.unit}
                </Text>
              )}
            </View>
          </View>

          {/* Direct Action Strip */}
          {!!activeContact.phone && (
            <View style={styles.commsRow}>
              <Pressable
                nativeID="crm-action-call"
                accessibilityRole="button"
                onPress={() => handleCall(activeContact.phone)}
                style={({ pressed }) => [
                  styles.commsPrimaryBtn,
                  {
                    backgroundColor: theme.accent,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Phone size={15} color={theme.accentInk} strokeWidth={2} />
                <Text
                  style={[styles.commsPrimaryText, { color: theme.accentInk }]}
                >
                  Call
                </Text>
              </Pressable>

              <Pressable
                nativeID="crm-action-whatsapp"
                accessibilityRole="button"
                onPress={() => handleWhatsApp(activeContact.phone)}
                style={({ pressed }) => [
                  styles.commsBtn,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <MessageCircle
                  size={15}
                  color={theme.accentText}
                  strokeWidth={2}
                />
                <Text style={[styles.commsBtnText, { color: theme.ink }]}>
                  WhatsApp
                </Text>
              </Pressable>

              <Pressable
                nativeID="crm-action-sms"
                accessibilityRole="button"
                onPress={() => handleSms(activeContact.phone)}
                style={({ pressed }) => [
                  styles.commsBtn,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <MessageSquare
                  size={15}
                  color={theme.inkSecondary}
                  strokeWidth={1.9}
                />
                <Text style={[styles.commsBtnText, { color: theme.ink }]}>
                  SMS
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copy phone number"
                onPress={() => handleCopyPhone(activeContact)}
                style={({ pressed }) => [
                  styles.commsIconOnlyBtn,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                {copiedId === activeContact.id ? (
                  <Check size={15} color={theme.accentText} strokeWidth={2.2} />
                ) : (
                  <Copy size={15} color={theme.inkSecondary} strokeWidth={1.9} />
                )}
              </Pressable>
            </View>
          )}
        </View>

        {/* Follow-up Banner */}
        {!!activeContact.followUpDate && (
          <View
            style={[
              styles.followUpCard,
              {
                backgroundColor: followInfo.isUrgent
                  ? theme.amberSoft
                  : theme.surface,
                borderColor: followInfo.isUrgent ? theme.amber : theme.border,
              },
            ]}
          >
            <View style={styles.followUpLeft}>
              <CalendarClock
                size={16}
                color={followInfo.isUrgent ? theme.amberText : theme.inkSecondary}
                strokeWidth={2}
              />
              <View>
                <Text
                  style={[
                    styles.followUpTitle,
                    {
                      color: followInfo.isUrgent ? theme.amberText : theme.ink,
                    },
                  ]}
                >
                  {followInfo.label}
                </Text>
              </View>
            </View>
            <View style={styles.followUpActions}>
              <Pressable
                onPress={() =>
                  store.updateContact(activeContact.id, {
                    followUpDate: addDaysToToday(3),
                  })
                }
                style={[
                  styles.followMiniBtn,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text
                  style={[styles.followMiniText, { color: theme.inkSecondary }]}
                >
                  +3d
                </Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  store.updateContact(activeContact.id, { followUpDate: '' })
                }
                style={[
                  styles.followMiniBtn,
                  { backgroundColor: theme.accent, borderColor: theme.accent },
                ]}
              >
                <Text
                  style={[styles.followMiniText, { color: theme.accentInk }]}
                >
                  Done
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Structured Metadata */}
        <View
          style={[
            styles.metaGridCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {!!activeContact.phone && (
            <View style={[styles.metaRow, { borderBottomColor: theme.border }]}>
              <View style={styles.metaLabelWrap}>
                <Phone size={13} color={theme.inkMuted} strokeWidth={1.9} />
                <Text style={[styles.metaLabel, { color: theme.inkMuted }]}>
                  Mobile
                </Text>
              </View>
              <Text
                selectable
                style={[
                  styles.metaValue,
                  { color: theme.ink, fontFamily: FONT_MONO },
                ]}
              >
                {activeContact.phone}
              </Text>
            </View>
          )}
          {!!activeContact.secondaryPhone && (
            <View style={[styles.metaRow, { borderBottomColor: theme.border }]}>
              <View style={styles.metaLabelWrap}>
                <Phone size={13} color={theme.inkMuted} strokeWidth={1.9} />
                <Text style={[styles.metaLabel, { color: theme.inkMuted }]}>
                  Alt / Ext
                </Text>
              </View>
              <Text
                selectable
                style={[
                  styles.metaValue,
                  { color: theme.ink, fontFamily: FONT_MONO },
                ]}
              >
                {activeContact.secondaryPhone}
              </Text>
            </View>
          )}
          {!!activeContact.baseLocation && (
            <View style={[styles.metaRow, { borderBottomColor: theme.border }]}>
              <View style={styles.metaLabelWrap}>
                <MapPin size={13} color={theme.inkMuted} strokeWidth={1.9} />
                <Text style={[styles.metaLabel, { color: theme.inkMuted }]}>
                  Base
                </Text>
              </View>
              <Text dir="auto" style={[styles.metaValue, { color: theme.ink }]}>
                {activeContact.baseLocation}
              </Text>
            </View>
          )}
          {!!activeContact.callsign && (
            <View style={[styles.metaRow, { borderBottomColor: theme.border }]}>
              <View style={styles.metaLabelWrap}>
                <Radio size={13} color={theme.inkMuted} strokeWidth={1.9} />
                <Text style={[styles.metaLabel, { color: theme.inkMuted }]}>
                  Callsign
                </Text>
              </View>
              <Text
                style={[
                  styles.metaValue,
                  { color: theme.ink, fontFamily: FONT_MONO },
                ]}
              >
                {activeContact.callsign}
              </Text>
            </View>
          )}
          {!!activeContact.email && (
            <View style={[styles.metaRow, { borderBottomColor: theme.border }]}>
              <View style={styles.metaLabelWrap}>
                <Mail size={13} color={theme.inkMuted} strokeWidth={1.9} />
                <Text style={[styles.metaLabel, { color: theme.inkMuted }]}>
                  Email
                </Text>
              </View>
              <Text selectable style={[styles.metaValue, { color: theme.ink }]}>
                {activeContact.email}
              </Text>
            </View>
          )}
          {activeContact.tags.length > 0 && (
            <View style={styles.tagsRow}>
              {activeContact.tags.map((tag) => (
                <View
                  key={tag}
                  style={[
                    styles.tagChip,
                    { backgroundColor: theme.surfaceSubtle },
                  ]}
                >
                  <Text
                    style={[styles.tagChipText, { color: theme.inkSecondary }]}
                  >
                    #{tag}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Persistent Notes */}
        {!!activeContact.notes && (
          <View
            style={[
              styles.notesCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
              NOTES
            </Text>
            <Text dir="auto" style={[styles.notesBody, { color: theme.ink }]}>
              {activeContact.notes}
            </Text>
          </View>
        )}

        {/* Interaction Log (CRM Timeline) */}
        <View style={styles.timelineSection}>
          <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
            INTERACTION LOG ({activeContact.interactions.length})
          </Text>

          <View
            style={[
              styles.logComposerCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.logTypeRow}>
              {(['call', 'message', 'meeting', 'note'] as const).map((t) => {
                const active = logType === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => setLogType(t)}
                    style={[
                      styles.logTypePill,
                      {
                        backgroundColor: active
                          ? theme.accentSoft
                          : theme.surfaceSubtle,
                        borderColor: active ? theme.accent : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.logTypeText,
                        { color: active ? theme.accentText : theme.inkSecondary },
                      ]}
                    >
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.logInputRow}>
              <TextInput
                nativeID="crm-log-input"
                value={logText}
                onChangeText={setLogText}
                onSubmitEditing={handleLogInteraction}
                placeholder="Log a call, shift update, or note..."
                placeholderTextColor={theme.inkMuted}
                dir="auto"
                style={[
                  styles.logInput,
                  {
                    color: theme.ink,
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                  },
                ]}
              />
              <Pressable
                nativeID="crm-log-submit-btn"
                accessibilityLabel="Save interaction log"
                onPress={handleLogInteraction}
                style={({ pressed }) => [
                  styles.logSubmitBtn,
                  {
                    backgroundColor: logText.trim()
                      ? theme.accent
                      : theme.surfaceSubtle,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Send
                  size={15}
                  color={logText.trim() ? theme.accentInk : theme.inkMuted}
                  strokeWidth={2}
                />
              </Pressable>
            </View>
          </View>

          {activeContact.interactions.length > 0 && (
            <View
              style={[
                styles.timelineList,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {activeContact.interactions.map((entry, idx) => {
                const isLast = idx === activeContact.interactions.length - 1;
                return (
                  <View
                    key={entry.id}
                    style={[
                      styles.timelineItem,
                      {
                        borderBottomColor: isLast ? 'transparent' : theme.border,
                        borderBottomWidth: isLast ? 0 : 1,
                      },
                    ]}
                  >
                    <View style={styles.timelineItemTop}>
                      <View
                        style={[
                          styles.timelineTypeBadge,
                          { backgroundColor: theme.surfaceSubtle },
                        ]}
                      >
                        <Text
                          style={[
                            styles.timelineTypeText,
                            { color: theme.inkSecondary },
                          ]}
                        >
                          {entry.type}
                        </Text>
                      </View>
                      <View style={styles.timelineRightMeta}>
                        <Text
                          style={[
                            styles.timelineDate,
                            { color: theme.inkMuted },
                          ]}
                        >
                          {formatDateShort(entry.createdAt)}
                        </Text>
                        <Pressable
                          accessibilityLabel="Delete log entry"
                          onPress={() =>
                            store.deleteContactInteraction(
                              activeContact.id,
                              entry.id,
                            )
                          }
                          style={{ padding: 2, cursor: 'pointer' }}
                        >
                          <X size={13} color={theme.inkMuted} strokeWidth={2} />
                        </Pressable>
                      </View>
                    </View>
                    <Text
                      dir="auto"
                      style={[styles.timelineSummary, { color: theme.ink }]}
                    >
                      {entry.summary}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    );
  };

  // --- TABLETOP POSE (Upper half = Contact Dossier, Lower flat half = Roster) ---
  if (layout.isTabletop && !embeddedCompact) {
    return (
      <View style={[styles.root, { backgroundColor: theme.bg }]}>
        <View style={{ height: layout.topSegmentHeight, flexShrink: 0 }}>
          {renderDossierPane(false)}
        </View>
        <View
          style={[
            styles.tabletopHinge,
            { backgroundColor: theme.foldDivider },
          ]}
        />
        <View style={{ flex: 1 }}>{renderRosterPane()}</View>
        {formOpen && (
          <ContactFormModal
            initial={editingContact}
            onSave={handleSaveForm}
            onClose={() => {
              setFormOpen(false);
              setEditingContact(null);
            }}
          />
        )}
      </View>
    );
  }

  // --- UNFOLDED DUAL-PANE VIEW (iPhone Duo 7.6" Inner Display) ---
  if (useSplitView) {
    return (
      <View style={[styles.dualRoot, { backgroundColor: theme.bg }]}>
        <View
          style={[
            styles.leftPane,
            { width: layout.leftPaneWidth, backgroundColor: theme.bg },
          ]}
        >
          {renderRosterPane()}
        </View>

        <View
          style={[
            styles.foldSeam,
            { width: layout.hingeGutter, backgroundColor: theme.foldDivider },
          ]}
        />

        <View style={styles.rightPane}>{renderDossierPane(false)}</View>

        {formOpen && (
          <ContactFormModal
            initial={editingContact}
            onSave={handleSaveForm}
            onClose={() => {
              setFormOpen(false);
              setEditingContact(null);
            }}
          />
        )}
      </View>
    );
  }

  // --- FOLDED OUTER DISPLAY (5.4") OR DUO SPLIT COMPACT PANE ---
  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      {compactDetailOpen && activeContact
        ? renderDossierPane(true)
        : renderRosterPane()}

      {formOpen && (
        <ContactFormModal
          initial={editingContact}
          onSave={handleSaveForm}
          onClose={() => {
            setFormOpen(false);
            setEditingContact(null);
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  dualRoot: {
    flex: 1,
    flexDirection: 'row',
    position: 'relative',
  },
  leftPane: {
    height: '100%',
    flexShrink: 0,
  },
  rightPane: {
    flex: 1,
    height: '100%',
  },
  foldSeam: {
    height: '100%',
    flexShrink: 0,
  },
  tabletopHinge: {
    height: 10,
    width: '100%',
  },
  rosterContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  rosterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 10,
  },
  pageTitle: {
    fontFamily: FONT_SANS,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.45,
  },
  splitPaneHeading: {
    fontFamily: FONT_SANS,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  subtitle: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    marginTop: 2,
    fontVariantNumeric: 'tabular-nums',
  },
  addPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    cursor: 'pointer',
  },
  addPrimaryText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 11,
    height: 39,
    gap: 8,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONT_SANS,
    fontSize: 14,
    outlineStyle: 'none',
  },
  clearBtn: {
    padding: 4,
    cursor: 'pointer',
  },
  filterStrip: {
    flexDirection: 'row',
    gap: 6,
    paddingBottom: 12,
    flexGrow: 0,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    cursor: 'pointer',
  },
  filterChipText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
  },
  rosterListContent: {
    paddingBottom: 26,
  },
  rosterCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 11,
    cursor: 'pointer',
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  contactRowMeta: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  contactNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  rankInline: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
    fontWeight: '500',
  },
  contactName: {
    fontFamily: FONT_SANS,
    fontSize: 14.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  contactSub: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
  },
  contactMetaTags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
  },
  statusTag: {
    paddingHorizontal: 6.5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusTagText: {
    fontFamily: FONT_SANS,
    fontSize: 10.5,
    fontWeight: '600',
  },
  followUpMini: {
    fontFamily: FONT_MONO,
    fontSize: 10.5,
    fontWeight: '500',
  },
  quickCallBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    cursor: 'pointer',
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyDossier: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 8,
  },
  emptyTitle: {
    fontFamily: FONT_SANS,
    fontSize: 15,
    fontWeight: '600',
  },
  emptySub: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  dossierScrollPad: {
    padding: 18,
    paddingBottom: 30,
    gap: 14,
  },
  dossierTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    cursor: 'pointer',
  },
  backBtnText: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '600',
  },
  statusBadgeLarge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.xs,
  },
  statusBadgeLargeText: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '600',
  },
  dossierTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  dossierIdentityCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 15,
    gap: 14,
  },
  identityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  dossierAvatar: {
    width: 50,
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dossierAvatarText: {
    fontFamily: FONT_SANS,
    fontSize: 17,
    fontWeight: '700',
  },
  identityNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  rankChip: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 5,
  },
  rankChipText: {
    fontFamily: FONT_MONO,
    fontSize: 11,
    fontWeight: '600',
  },
  dossierName: {
    fontFamily: FONT_SANS,
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  dossierRole: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '500',
  },
  dossierUnit: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
  },
  commsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  commsPrimaryBtn: {
    flex: 1,
    minWidth: 88,
    height: 38,
    borderRadius: RADII.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    cursor: 'pointer',
  },
  commsPrimaryText: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '600',
  },
  commsBtn: {
    flex: 1,
    minWidth: 88,
    height: 38,
    borderRadius: RADII.sm,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    cursor: 'pointer',
  },
  commsBtnText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
  },
  commsIconOnlyBtn: {
    width: 38,
    height: 38,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  followUpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
    gap: 10,
  },
  followUpLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  followUpTitle: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
  },
  followUpActions: {
    flexDirection: 'row',
    gap: 6,
  },
  followMiniBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADII.xs,
    borderWidth: 1,
    cursor: 'pointer',
  },
  followMiniText: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '600',
  },
  metaGridCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  metaLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  metaLabel: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '500',
  },
  metaValue: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'right',
    flexShrink: 1,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tagChip: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: RADII.xs,
  },
  tagChipText: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
  },
  notesCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 14,
    gap: 6,
  },
  sectionKicker: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.7,
  },
  notesBody: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    lineHeight: 20,
  },
  timelineSection: {
    gap: 8,
  },
  logComposerCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 10,
    gap: 8,
  },
  logTypeRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  logTypePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.xs,
    borderWidth: 1,
    cursor: 'pointer',
  },
  logTypeText: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '600',
  },
  logInputRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  logInput: {
    flex: 1,
    height: 37,
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingHorizontal: 11,
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    outlineStyle: 'none',
  },
  logSubmitBtn: {
    width: 37,
    height: 37,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  timelineList: {
    borderWidth: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  timelineItem: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 5,
  },
  timelineItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timelineTypeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  timelineTypeText: {
    fontFamily: FONT_MONO,
    fontSize: 10.5,
    fontWeight: '500',
    textTransform: 'uppercase',
  },
  timelineRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timelineDate: {
    fontFamily: FONT_MONO,
    fontSize: 11,
  },
  timelineSummary: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    lineHeight: 19,
  },
});
