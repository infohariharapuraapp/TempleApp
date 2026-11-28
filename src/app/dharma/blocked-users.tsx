import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { getToken } from '@/services/authStorage';
import {
  fetchDharmaBlockedUsers,
  unblockDharmaUser,
  type DharmaBlockedUser,
} from '@/services/dharmaApi';
export const blockedUserLabels = {
  en: [
    'Manage Blocked Users',
    'No blocked users',
    'Unblock',
    'Unblock this devotee?',
    'Their approved content will become visible again.',
    'Cancel',
    'Please log in to continue.',
    'Unable to complete request. Please try again.',
    'Retry',
  ],
  te: [
    'బ్లాక్ చేసిన వినియోగదారులు',
    'బ్లాక్ చేసిన వినియోగదారులు లేరు',
    'అన్‌బ్లాక్',
    'ఈ భక్తుడిని అన్‌బ్లాక్ చేయాలా?',
    'వారి ఆమోదించిన కంటెంట్ మళ్లీ కనిపిస్తుంది.',
    'రద్దు',
    'దయచేసి లాగిన్ చేయండి.',
    'అభ్యర్థన విఫలమైంది. మళ్లీ ప్రయత్నించండి.',
    'మళ్లీ ప్రయత్నించండి',
  ],
  kn: [
    'ನಿರ್ಬಂಧಿಸಿದ ಬಳಕೆದಾರರು',
    'ನಿರ್ಬಂಧಿಸಿದ ಬಳಕೆದಾರರಿಲ್ಲ',
    'ನಿರ್ಬಂಧ ತೆರವುಗೊಳಿಸಿ',
    'ಈ ಭಕ್ತರ ನಿರ್ಬಂಧ ತೆರವುಗೊಳಿಸಬೇಕೇ?',
    'ಅವರ ಅನುಮೋದಿತ ವಿಷಯ ಮತ್ತೆ ಕಾಣಿಸುತ್ತದೆ.',
    'ರದ್ದು',
    'ದಯವಿಟ್ಟು ಲಾಗಿನ್ ಮಾಡಿ.',
    'ವಿನಂತಿ ವಿಫಲವಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
  ],
  hi: [
    'ब्लॉक किए गए यूज़र',
    'कोई ब्लॉक किया गया यूज़र नहीं है',
    'अनब्लॉक करें',
    'इस भक्त को अनब्लॉक करें?',
    'उनकी स्वीकृत सामग्री फिर दिखाई देगी।',
    'रद्द करें',
    'कृपया लॉग इन करें।',
    'अनुरोध विफल रहा। पुनः प्रयास करें।',
    'पुनः प्रयास करें',
  ],
  ta: [
    'தடுக்கப்பட்ட பயனர்கள்',
    'தடுக்கப்பட்ட பயனர்கள் இல்லை',
    'தடையை நீக்கு',
    'இந்த பக்தரின் தடையை நீக்க வேண்டுமா?',
    'அவர்களின் அங்கீகரிக்கப்பட்ட பதிவுகள் மீண்டும் தெரியும்.',
    'ரத்து',
    'தயவுசெய்து உள்நுழையவும்.',
    'கோரிக்கை தோல்வியடைந்தது. மீண்டும் முயற்சிக்கவும்.',
    'மீண்டும் முயற்சிக்கவும்',
  ],
};
export default function BlockedUsersScreen() {
  const { i18n } = useTranslation();
  const language =
    (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];
  const labels =
    blockedUserLabels[language as keyof typeof blockedUserLabels]
    ?? blockedUserLabels.en;
  const [users, setUsers] = useState<DharmaBlockedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'login' | 'request' | null>(null);
  const generation = useRef(0);
  const session = useRef<string | null>(null);
  const actionLock = useRef(false);
  const load = useCallback(async () => {
    const request = ++generation.current;
    setUsers([]);
    setLoading(true);
    setError(null);
    session.current = null;
    try {
      const token = await getToken();
      if (request !== generation.current) return;
      if (!token) {
        setError('login');
        return;
      }
      const result = await fetchDharmaBlockedUsers(token);
      if (
        request !== generation.current ||
        (await getToken()) !== token
      ) return;
      session.current = token;
      setUsers(result.blockedUsers);
    } catch {
      if (request === generation.current) {
        setError('request');
      }
    } finally {
      if (request === generation.current) {
        setLoading(false);
      }
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        generation.current++;
        session.current = null;
        setUsers([]);
      };
    }, [load])
  );
  const confirmUnblock = (user: DharmaBlockedUser) => {
    if (actionLock.current || !session.current) return;
    const token = session.current;
    const request = generation.current;
    actionLock.current = true;
    setBusy(true);
    const release = () => {
      actionLock.current = false;
      setBusy(false);
    };
    Alert.alert(labels[3], labels[4], [
      {
        text: labels[5],
        style: 'cancel',
        onPress: release,
      },
      {
        text: labels[2],
        onPress: async () => {
          try {
            if (
              generation.current !== request ||
              (await getToken()) !== token
            ) return;
            await unblockDharmaUser(user.user_id, token);
            if (
              generation.current === request &&
              (await getToken()) === token
            ) {
              await load();
            }
          } catch {
            if (generation.current === request) {
              Alert.alert(labels[7]);
            }
          } finally {
            release();
          }
        },
      },
    ], { cancelable: false });
  };
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={labels[5]}
          onPress={() => router.back()}
          style={styles.back}
        >
          <Ionicons name="arrow-back" size={24} color="#6B1720" />
        </TouchableOpacity>
        <Text style={styles.title}>{labels[0]}</Text>
      </View>
      {loading ? (
        <ActivityIndicator
          size="large"
          color="#6B1720"
          style={{ marginTop: 40 }}
        />
      ) : error ? (
        <View style={styles.empty}>
          <Text style={styles.message}>
            {error === 'login' ? labels[6] : labels[7]}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.button}
            onPress={() => void load()}
          >
            <Text style={styles.buttonText}>{labels[8]}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={users}
          keyExtractor={item => String(item.user_id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="shield-checkmark-outline"
                size={44} color="#C69A3A" />
              <Text style={styles.message}>{labels[1]}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Ionicons name="person-circle-outline"
                size={34} color="#6B1720" />
              <Text style={styles.name}>
                {item.devotee_name}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                disabled={busy}
                style={[styles.button, busy && { opacity: 0.5 }]}
                onPress={() => confirmUnblock(item)}
              >
                <Text style={styles.buttonText}>{labels[2]}</Text>
              </TouchableOpacity>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFFDF8',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E8DCCB',
  },
  back: {
    padding: 10,
    marginRight: 8,
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
    color: '#6B1720',
  },
  list: {
    padding: 16,
  },
  card: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8DCCB',
    borderRadius: 14,
  },
  name: {
    flex: 1,
    fontSize: 15,
    color: '#30241F',
    fontWeight: '600',
  },
  button: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#6B1720',
    borderRadius: 10,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  empty: {
    alignItems: 'center',
    padding: 30,
    gap: 16,
  },
  message: {
    textAlign: 'center',
    fontSize: 15,
    color: '#30241F',
  },
});