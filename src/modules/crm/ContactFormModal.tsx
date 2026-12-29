import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { FONT_MONO, FONT_SANS, RADII } from '../../theme/tokens';
import {
  ARMY_RANKS,
  CONTACT_STATUSES,
  type ArmyContact,
  type ContactStatus,
} from '../../types/models';

export type ContactFormValues = Omit<
  ArmyContact,
  'id' | 'interactions' | 'createdAt' | 'updatedAt'
>;

interface ContactFormModalProps {
  initial?: ArmyContact | null;
  onSave: (values: ContactFormValues) => void;
  onClose: () => void;
}

function quickDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const ContactFormModal: React.FC<ContactFormModalProps> = ({
  initial,
  onSave,
  onClose,
}) => {
  const { theme } = useTheme();

  const [fullName, setFullName] = useState(initial?.fullName ?? '');
  const [rank, setRank] = useState(initial?.rank ?? '');
  const [unit, setUnit] = useState(initial?.unit ?? '');
  const [role, setRole] = useState(initial?.role ?? '');
  const [baseLocation, setBaseLocation] = useState(initial?.baseLocation ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [secondaryPhone, setSecondaryPhone] = useState(
    initial?.secondaryPhone ?? '',
  );
  const [callsign, setCallsign] = useState(initial?.callsign ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [status, setStatus] = useState<ContactStatus>(
    initial?.status ?? 'Active',
  );
  const [tagsRaw, setTagsRaw] = useState((initial?.tags ?? []).join(', '));
  const [followUpDate, setFollowUpDate] = useState(initial?.followUpDate ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [pinned, setPinned] = useState(initial?.pinned ?? false);
  const [error, setError] = useState('');

  const handleSubmit = () => {
    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    onSave({
      fullName: fullName.trim(),
      rank: rank.trim(),
      unit: unit.trim(),
      role: role.trim(),
      baseLocation: baseLocation.trim(),
      phone: phone.trim(),
      secondaryPhone: secondaryPhone.trim(),
      email: email.trim(),
      callsign: callsign.trim(),
      status,
      tags,
      notes: notes.trim(),
      followUpDate: followUpDate.trim(),
      pinned,
    });
  };

  const inputStyle = [
    styles.input,
    {
      color: theme.ink,
      backgroundColor: theme.surfaceSubtle,
      borderColor: theme.border,
    },
  ];

  return (
    <View style={styles.backdrop}>
      <Pressable style={styles.scrim} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          { backgroundColor: theme.surface, borderColor: theme.borderStrong },
        ]}
      >
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.ink }]}>
            {initial ? 'Edit Contact' : 'New Army Contact'}
          </Text>
          <Pressable
            accessibilityLabel="Close form"
            onPress={onClose}
            style={styles.closeBtn}
          >
            <X size={18} color={theme.inkSecondary} strokeWidth={2} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.bodyScroll}
          contentContainerStyle={styles.bodyContent}
          keyboardShouldPersistTaps="handled"
        >
          {!!error && (
            <View
              style={[
                styles.errorBanner,
                { backgroundColor: theme.dangerSoft },
              ]}
            >
              <Text style={[styles.errorText, { color: theme.danger }]}>
                {error}
              </Text>
            </View>
          )}

          {/* Full Name */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.inkSecondary }]}>
              Full Name *
            </Text>
            <TextInput
              nativeID="crm-form-fullname"
              value={fullName}
              onChangeText={(v) => {
                setFullName(v);
                if (error) setError('');
              }}
              placeholder="e.g. Daniel Cohen"
              placeholderTextColor={theme.inkMuted}
              autoFocus
              dir="auto"
              style={inputStyle}
            />
          </View>

          {/* Rank picker + custom */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.inkSecondary }]}>
              Rank
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0, flexShrink: 0 }}
              contentContainerStyle={styles.pillRow}
            >
              {ARMY_RANKS.map((r) => {
                const active = rank === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => setRank(active ? '' : r)}
                    style={[
                      styles.pill,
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
                        styles.pillText,
                        { color: active ? theme.accentText : theme.inkSecondary },
                      ]}
                    >
                      {r}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <TextInput
              value={rank}
              onChangeText={setRank}
              placeholder="Or type custom rank (e.g. סרן, רס״ל)..."
              placeholderTextColor={theme.inkMuted}
              dir="auto"
              style={inputStyle}
            />
          </View>

          {/* Status */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.inkSecondary }]}>
              Category / Status
            </Text>
            <View style={styles.wrapRow}>
              {CONTACT_STATUSES.map((st) => {
                const active = status === st;
                return (
                  <Pressable
                    key={st}
                    onPress={() => setStatus(st)}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active
                          ? theme.accent
                          : theme.surfaceSubtle,
                        borderColor: active ? theme.accent : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        { color: active ? theme.accentInk : theme.inkSecondary },
                      ]}
                    >
                      {st}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Unit & Role */}
          <View style={styles.twoCol}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.label, { color: theme.inkSecondary }]}>
                Unit / Battalion
              </Text>
              <TextInput
                nativeID="crm-form-unit"
                value={unit}
                onChangeText={setUnit}
                placeholder="Company B · 51st Bn"
                placeholderTextColor={theme.inkMuted}
                dir="auto"
                style={inputStyle}
              />
            </View>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.label, { color: theme.inkSecondary }]}>
                Role / Billet
              </Text>
              <TextInput
                nativeID="crm-form-role"
                value={role}
                onChangeText={setRole}
                placeholder="Logistics NCO"
                placeholderTextColor={theme.inkMuted}
                dir="auto"
                style={inputStyle}
              />
            </View>
          </View>

          {/* Phone & Secondary */}
          <View style={styles.twoCol}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.label, { color: theme.inkSecondary }]}>
                Phone (Call / WhatsApp)
              </Text>
              <TextInput
                nativeID="crm-form-phone"
                value={phone}
                onChangeText={setPhone}
                placeholder="+972 52-000-0000"
                placeholderTextColor={theme.inkMuted}
                keyboardType="phone-pad"
                style={[inputStyle, { fontFamily: FONT_MONO }]}
              />
            </View>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.label, { color: theme.inkSecondary }]}>
                Extension / Alt Phone
              </Text>
              <TextInput
                value={secondaryPhone}
                onChangeText={setSecondaryPhone}
                placeholder="Base ext or alt"
                placeholderTextColor={theme.inkMuted}
                keyboardType="phone-pad"
                style={[inputStyle, { fontFamily: FONT_MONO }]}
              />
            </View>
          </View>

          {/* Base & Callsign */}
          <View style={styles.twoCol}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.label, { color: theme.inkSecondary }]}>
                Base / Location
              </Text>
              <TextInput
                value={baseLocation}
                onChangeText={setBaseLocation}
                placeholder="Depot 4 · HQ"
                placeholderTextColor={theme.inkMuted}
                dir="auto"
                style={inputStyle}
              />
            </View>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.label, { color: theme.inkSecondary }]}>
                Callsign / Radio
              </Text>
              <TextInput
                value={callsign}
                onChangeText={setCallsign}
                placeholder="Bravo-6"
                placeholderTextColor={theme.inkMuted}
                dir="auto"
                style={[inputStyle, { fontFamily: FONT_MONO }]}
              />
            </View>
          </View>

          {/* Follow-up date */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.inkSecondary }]}>
              Follow-Up Reminder (YYYY-MM-DD)
            </Text>
            <View style={styles.followUpRow}>
              <TextInput
                value={followUpDate}
                onChangeText={setFollowUpDate}
                placeholder="2026-12-30"
                placeholderTextColor={theme.inkMuted}
                style={[inputStyle, { flex: 1, fontFamily: FONT_MONO }]}
              />
              <Pressable
                onPress={() => setFollowUpDate(quickDateOffset(0))}
                style={[
                  styles.quickDateBtn,
                  { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.quickDateText, { color: theme.inkSecondary }]}>
                  Today
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setFollowUpDate(quickDateOffset(1))}
                style={[
                  styles.quickDateBtn,
                  { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.quickDateText, { color: theme.inkSecondary }]}>
                  +1d
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setFollowUpDate(quickDateOffset(7))}
                style={[
                  styles.quickDateBtn,
                  { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.quickDateText, { color: theme.inkSecondary }]}>
                  +7d
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Email & Tags */}
          <View style={styles.twoCol}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.label, { color: theme.inkSecondary }]}>
                Email (optional)
              </Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="name@unit.mil"
                placeholderTextColor={theme.inkMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                style={inputStyle}
              />
            </View>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.label, { color: theme.inkSecondary }]}>
                Tags (comma separated)
              </Text>
              <TextInput
                value={tagsRaw}
                onChangeText={setTagsRaw}
                placeholder="HQ, Gear, Carpool"
                placeholderTextColor={theme.inkMuted}
                dir="auto"
                style={inputStyle}
              />
            </View>
          </View>

          {/* Persistent Notes */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.inkSecondary }]}>
              Notes
            </Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Hours, building, preferences, key details..."
              placeholderTextColor={theme.inkMuted}
              multiline
              numberOfLines={3}
              dir="auto"
              style={[inputStyle, styles.textArea]}
            />
          </View>

          <Pressable
            onPress={() => setPinned((p) => !p)}
            style={styles.pinToggleRow}
          >
            <View
              style={[
                styles.pinCheckbox,
                {
                  backgroundColor: pinned ? theme.accent : 'transparent',
                  borderColor: pinned ? theme.accent : theme.borderStrong,
                },
              ]}
            />
            <Text style={[styles.pinToggleText, { color: theme.ink }]}>
              Pin to top of roster
            </Text>
          </Pressable>
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: theme.border }]}>
          <Pressable
            onPress={onClose}
            style={[
              styles.cancelBtn,
              { backgroundColor: theme.surfaceSubtle },
            ]}
          >
            <Text style={[styles.cancelText, { color: theme.inkSecondary }]}>
              Cancel
            </Text>
          </Pressable>
          <Pressable
            nativeID="crm-form-save-btn"
            onPress={handleSubmit}
            style={[styles.saveBtn, { backgroundColor: theme.accent }]}
          >
            <Text style={[styles.saveText, { color: theme.accentInk }]}>
              {initial ? 'Save Contact' : 'Add Contact'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 60,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
  },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(14, 16, 15, 0.52)',
  },
  sheet: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '90%',
    borderRadius: RADII.lg,
    borderWidth: 1,
    overflow: 'hidden',
    zIndex: 61,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontFamily: FONT_SANS,
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.25,
  },
  closeBtn: {
    padding: 4,
    cursor: 'pointer',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 18,
    gap: 12,
  },
  errorBanner: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.sm,
  },
  errorText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '500',
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '600',
  },
  input: {
    height: 40,
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: FONT_SANS,
    fontSize: 14.5,
    outlineStyle: 'none',
  },
  textArea: {
    height: 78,
    paddingTop: 10,
    paddingBottom: 10,
    textAlignVertical: 'top',
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  pillRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.xs,
    borderWidth: 1,
    cursor: 'pointer',
  },
  pillText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  followUpRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  quickDateBtn: {
    height: 40,
    paddingHorizontal: 10,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  quickDateText: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
    fontWeight: '500',
  },
  pinToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
    cursor: 'pointer',
  },
  pinCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.75,
  },
  pinToggleText: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.sm,
    cursor: 'pointer',
  },
  cancelText: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '600',
  },
  saveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADII.sm,
    cursor: 'pointer',
  },
  saveText: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '600',
  },
});
