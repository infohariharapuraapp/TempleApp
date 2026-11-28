import { blockDharmaUser } from '@/services/dharmaApi';
import { useTranslation } from 'react-i18next';
import dharmaI18n from '@/localization/i18n';
import { getToken } from '@/services/authStorage';

  import React, {
    useCallback,
    useEffect,
    useRef,
    useState,
  } from 'react';

  import {
    ActivityIndicator,
    Alert,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
  } from 'react-native';

  import { SafeAreaView } from 'react-native-safe-area-context';

  import {
    router,
    useFocusEffect,
    useLocalSearchParams,
  } from 'expo-router';

  import { Ionicons } from '@expo/vector-icons';

  import ReportDialog from './ReportDialog';
  import { apiRequest } from '@/services/api';

  import {
    fetchDharmaQuestionById,
    fetchMyDharmaAnswer,
    editMyDharmaAnswer,
    type MyDharmaAnswer,
    submitDharmaAnswer,
    toggleDharmaHelpful,
    type DharmaAnswer,
    type DharmaQuestionDetails,
  } from '@/services/dharmaApi';

  // ========================================
  // COLORS
  // ========================================

  
function localizeDharmaError(value: string): string {
  if (
    value.trim().toLowerCase() ===
    'your dharma posting permission is suspended'
  ) {
    const messages: Record<string, string> = {
      en: 'Your Dharma posting permission is suspended. Please contact the temple administration.',
      te: 'మీ ధర్మ సందేహం పోస్ట్ చేసే అనుమతి నిలిపివేయబడింది. దయచేసి ఆలయ నిర్వాహకులను సంప్రదించండి.',
      kn: 'ನಿಮ್ಮ ಧರ್ಮ ಸಂದೇಹ ಪೋಸ್ಟ್ ಮಾಡುವ ಅನುಮತಿಯನ್ನು ಅಮಾನತುಗೊಳಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ದೇವಸ್ಥಾನದ ಆಡಳಿತವನ್ನು ಸಂಪರ್ಕಿಸಿ.',
      hi: 'धर्म संदेह में पोस्ट करने की आपकी अनुमति निलंबित है। कृपया मंदिर प्रशासन से संपर्क करें।',
      ta: 'தர்ம சந்தேகத்தில் பதிவிடுவதற்கான உங்கள் அனுமதி இடைநிறுத்தப்பட்டுள்ளது. கோவில் நிர்வாகத்தை தொடர்பு கொள்ளவும்.',
    };
    const language = (
      dharmaI18n.resolvedLanguage ||
      dharmaI18n.language ||
      'en'
    ).toLowerCase().split('-')[0];
    return messages[language] || messages.en;
  }
  const key = value.trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const translationKey = 'dharmaLocal.' + key;
  return dharmaI18n.exists(translationKey)
    ? String(dharmaI18n.t(translationKey))
    : String(dharmaI18n.t(
        'dharmaLocal.something_went_wrong_please_try_again'
      ));
}

const COLORS = {
    background: '#FFFDF8',
    white: '#FFFFFF',
    maroon: '#6B1720',
    gold: '#C69A3A',
    cream: '#F7EBD7',
    text: '#30241F',
    muted: '#8E8175',
    border: '#E8DCCB',
    green: '#347C52',
  };

  const DEFAULT_MAX_ANSWERS = 10;

  // ========================================
  // HELPERS
  // ========================================

  function formatDate(value?: string) {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    return date.toLocaleDateString(
      (dharmaI18n.resolvedLanguage ||
        dharmaI18n.language ||
        'en').split('-')[0] + '-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  function getErrorMessage(error: unknown) {
    return error instanceof Error
      ? error.message
      : 'Something went wrong. Please try again.';
  }

  type ReportTarget =
    | { type: 'question'; id: number }
    | { type: 'answer'; id: number };

  // ========================================
  // QUESTION DETAILS SCREEN
  // ========================================

  export default function DharmaQuestionDetailsScreen() {
  // DHARMA_LANGUAGE_V1
  const { t, i18n } = useTranslation();
  const language =
    (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];

    const { id } = useLocalSearchParams<{ id: string }>();
    const questionId = Number(id);

    const [question, setQuestion] =
      useState<DharmaQuestionDetails | null>(null);
      const [currentUserId, setCurrentUserId] =
  useState<number | null>(null);

    const [answers, setAnswers] =
      useState<DharmaAnswer[]>([]);

    const [slotsUsed, setSlotsUsed] = useState(0);

    const [maxAnswers, setMaxAnswers] =
      useState(DEFAULT_MAX_ANSWERS);

    const [myAnswer, setMyAnswer] =
      useState<MyDharmaAnswer | null>(null);
    const [myAnswerReady, setMyAnswerReady] = useState(false);
    const [myAnswerFailed, setMyAnswerFailed] = useState(false);
    const [myAnswerQuestionId, setMyAnswerQuestionId] =
      useState<number | null>(null);
    const [editingMyAnswer, setEditingMyAnswer] = useState(false);
    const [editAnswerText, setEditAnswerText] = useState('');
    const [savingMyAnswer, setSavingMyAnswer] = useState(false);
    const myAnswerSessionRef = useRef<string | null>(null);
    const savingMyAnswerRef = useRef(false);
    const [answerText, setAnswerText] = useState('');
    const [keyboardVisible, setKeyboardVisible] = useState(false);
    const scrollRef = useRef<ScrollView>(null);
    const answerSectionY = useRef(0);

    useEffect(() => {
      const show = Keyboard.addListener('keyboardDidShow', () => {
        setKeyboardVisible(true);
      });
      const hide = Keyboard.addListener('keyboardDidHide', () => {
        setKeyboardVisible(false);
      });
      return () => { show.remove(); hide.remove(); };
    }, []);

    const scrollToAnswer = () => {
      setTimeout(() => {
        scrollRef.current?.scrollTo({
          y: Math.max(0, answerSectionY.current - 15),
          animated: true,
        });
      }, 300);
    };

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const [error, setError] =
      useState<string | null>(null);

    const [votingIds, setVotingIds] =
      useState<number[]>([]);

    const [votedIds, setVotedIds] =
      useState<number[]>([]);

    // ========================================
    // REPORT STATE
    // ========================================

    const [reportTarget, setReportTarget] =
      useState<ReportTarget | null>(null);

    const openQuestionReport = () => {
      if (
        !Number.isSafeInteger(questionId) ||
        questionId <= 0
      ) {
        return;
      }

      setReportTarget({
        type: 'question',
        id: questionId,
      });
    };

    const openAnswerReport = (answerId: number) => {
      setReportTarget({
        type: 'answer',
        id: answerId,
      });
    };

    const closeReport = () => {
      setReportTarget(null);
    };

    // ========================================
    // REFS
    // ========================================

    const blockRequestRef = useRef(false);
    const [blockingUser, setBlockingUser] = useState(false);
    const safetyText = {
      en: ['Block User', 'Block this devotee?', 'Their community questions and answers will be hidden from you.', 'Cancel', 'Block', 'User blocked', 'Unable to block user. Please try again.'],
      te: ['వినియోగదారుని బ్లాక్ చేయండి', 'ఈ భక్తుడిని బ్లాక్ చేయాలా?', 'వారి ప్రశ్నలు మరియు సమాధానాలు మీకు కనిపించవు.', 'రద్దు', 'బ్లాక్', 'వినియోగదారుని బ్లాక్ చేశారు', 'బ్లాక్ చేయడం సాధ్యపడలేదు. మళ్లీ ప్రయత్నించండి.'],
      kn: ['ಬಳಕೆದಾರರನ್ನು ನಿರ್ಬಂಧಿಸಿ', 'ಈ ಭಕ್ತರನ್ನು ನಿರ್ಬಂಧಿಸಬೇಕೇ?', 'ಅವರ ಪ್ರಶ್ನೆಗಳು ಮತ್ತು ಉತ್ತರಗಳು ನಿಮಗೆ ಕಾಣಿಸುವುದಿಲ್ಲ.', 'ರದ್ದು', 'ನಿರ್ಬಂಧಿಸಿ', 'ಬಳಕೆದಾರರನ್ನು ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ', 'ನಿರ್ಬಂಧಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.'],
      hi: ['यूज़र को ब्लॉक करें', 'इस भक्त को ब्लॉक करें?', 'उनके सामुदायिक प्रश्न और उत्तर आपको दिखाई नहीं देंगे।', 'रद्द करें', 'ब्लॉक करें', 'यूज़र ब्लॉक किया गया', 'ब्लॉक नहीं हो सका। पुनः प्रयास करें।'],
      ta: ['பயனரைத் தடுக்கவும்', 'இந்த பக்தரைத் தடுக்க வேண்டுமா?', 'அவர்களின் கேள்விகளும் பதில்களும் உங்களுக்குத் தெரியாது.', 'ரத்து', 'தடுக்கவும்', 'பயனர் தடுக்கப்பட்டார்', 'தடுக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'],
    };
    const safety = safetyText[
      language as keyof typeof safetyText
    ] ?? safetyText.en;
    const confirmDharmaBlock = async (
      type: 'question' | 'answer',
      id: number
    ) => {
      if (blockRequestRef.current) return;
      blockRequestRef.current = true;
      setBlockingUser(true);
      const screenRequest = requestRef.current;
      const release = () => {
        blockRequestRef.current = false;
        setBlockingUser(false);
      };
      try {
        const token = await getToken();
        if (!token || screenRequest !== requestRef.current) {
          release();
          return;
        }
        Alert.alert(safety[1], safety[2], [
          {
            text: safety[3],
            style: 'cancel',
            onPress: release,
          },
          {
            text: safety[4],
            style: 'destructive',
            onPress: async () => {
              try {
                if (
                  screenRequest !== requestRef.current ||
                  (await getToken()) !== token
                ) return;
                await blockDharmaUser(type, id, token);
                if (
                  screenRequest !== requestRef.current ||
                  (await getToken()) !== token
                ) return;
                setQuestion(null);
                setAnswers([]);
                setReportTarget(null);
                Alert.alert(safety[5]);
                if (type === 'question') {
                  router.back();
                } else {
                  await loadQuestion();
                }
              } catch {
                if (
                  screenRequest === requestRef.current &&
                  (await getToken()) === token
                ) {
                  Alert.alert(safety[6]);
                }
              } finally {
                release();
              }
            },
          },
        ], { cancelable: false });
      } catch {
        release();
        Alert.alert(safety[6]);
      }
    };
    const submittingRef = useRef(false);
    const votingRef = useRef<Set<number>>(new Set());
    const requestRef = useRef(0);

    // ========================================
    // ANSWER COUNTS
    // ========================================

    const remaining = Math.max(
      0,
      maxAnswers - slotsUsed
    );

    const isFull = remaining === 0;

    const officialAnswers = answers.filter(
      (item) => item.answer_type === 'official'
    );

    const communityAnswers = answers.filter(
      (item) => item.answer_type === 'community'
    );

    // ========================================
    // LOAD QUESTION
    // ========================================

    const loadQuestion = useCallback(
      async (isRefresh = false) => {
        const requestId = ++requestRef.current;
        setMyAnswerReady(false);
        setMyAnswerFailed(false);
        setMyAnswer(null);
        setMyAnswerQuestionId(null);
        myAnswerSessionRef.current = null;

        if (
          !Number.isSafeInteger(questionId) ||
          questionId <= 0
        ) {
          setQuestion(null);
          setAnswers([]);
          setError('Invalid question ID.');
          setLoading(false);
          setRefreshing(false);
          return;
        }

        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        setError(null);

        try {
          const response =
                        await fetchDharmaQuestionById(questionId);

          if (requestId !== requestRef.current) {
            return;
          }

          if (!response.success || !response.question) {
            throw new Error('Question not found.');
          }
try {
    const sessionToken = await getToken();
  const profile = await apiRequest<{
    success: boolean;
    data?: { id: number };
    user?: { id: number };
  }>('/auth/me', { token: sessionToken ?? '' });

  if (requestId !== requestRef.current) {
    return;
  }

  const loggedInUser = profile.data ?? profile.user;

  const userId =
    profile.success && loggedInUser
      ? Number(loggedInUser.id)
      : null;

    const validUserId =
    userId !== null &&
    Number.isSafeInteger(userId) &&
    userId > 0
      ? userId
      : null;
  const activeToken = await getToken();
  if (requestId !== requestRef.current) {
    return;
  }
  if (!sessionToken || activeToken !== sessionToken) {
    setCurrentUserId(null);
    setEditingMyAnswer(false);
    setEditAnswerText('');
    return;
  }
  setCurrentUserId(validUserId);
  if (validUserId !== null) {
    try {
      const own = await fetchMyDharmaAnswer(questionId, sessionToken);
      const latestToken = await getToken();
      if (requestId !== requestRef.current) {
        return;
      }
      if (latestToken !== sessionToken) {
        setCurrentUserId(null);
        setEditingMyAnswer(false);
        setEditAnswerText('');
        return;
      }
      if (
        !own.success ||
        (own.answer && own.answer.question_id !== questionId)
      ) {
        throw new Error('Failed to fetch your answer');
      }
      myAnswerSessionRef.current = sessionToken;
      setMyAnswer(own.answer);
      setMyAnswerQuestionId(questionId);
      setMyAnswerReady(true);
      setMyAnswerFailed(false);
    } catch {
      if (requestId === requestRef.current) {
        setMyAnswer(null);
        setMyAnswerReady(false);
        setMyAnswerFailed(true);
      }
    }
  }
} catch (error) {
  console.error('Unable to load logged-in user:', error);

  if (requestId !== requestRef.current) {
    return;
  }

  setCurrentUserId(null);
}
          setQuestion(response.question);

const loadedAnswers = response.answers ?? [];

setAnswers(loadedAnswers);

// Restore the logged-in devotee's liked answers
setVotedIds(
  loadedAnswers
    .filter((answer) => answer.is_liked === true)
    .map((answer) => answer.id)
);

          setSlotsUsed(
            Math.max(
              0,
              Number(
                response.communityAnswerSlotsUsed ?? 0
              )
            )
          );

          setMaxAnswers(
            Math.max(
              1,
              Number(
                response.maxCommunityAnswers ??
                DEFAULT_MAX_ANSWERS
              )
            )
          );
        } catch (err) {
          if (requestId !== requestRef.current) {
            return;
          }

          console.error(
            'Load Dharma question error:',
            err
          );

          setError(getErrorMessage(err));

          if (!isRefresh) {
            setQuestion(null);
            setAnswers([]);
          }
        } finally {
          if (requestId === requestRef.current) {
            setLoading(false);
            setRefreshing(false);
          }
        }
      },
      [questionId, language]
    );

    useFocusEffect(
      useCallback(() => {
        loadQuestion();

        return () => {
          requestRef.current += 1;
          myAnswerSessionRef.current = null;
          setMyAnswer(null);
          setMyAnswerReady(false);
          setMyAnswerQuestionId(null);
          setEditingMyAnswer(false);
          setEditAnswerText('');
          setAnswerText('');
          setReportTarget(null);
          setVotedIds([]);
          setCurrentUserId(null);
        };
      }, [loadQuestion])
    );

    // ========================================
    // SUBMIT ANSWER
    // ========================================

    const canEditMyAnswer =
      myAnswerReady &&
      myAnswerQuestionId === questionId &&
      currentUserId !== null &&
      myAnswer !== null &&
      myAnswer.status !== 'hidden';
    const startEditingMyAnswer = async () => {
      if (!canEditMyAnswer || !myAnswer || savingMyAnswerRef.current) {
        return;
      }
      const requestId = requestRef.current;
      const session = myAnswerSessionRef.current;
      const token = await getToken();
      if (
        !session ||
        token !== session ||
        requestId !== requestRef.current
      ) {
        return;
      }
      setEditAnswerText(myAnswer.answer);
      setEditingMyAnswer(true);
    };
    const cancelEditingMyAnswer = () => {
      if (savingMyAnswerRef.current) return;
      Keyboard.dismiss();
      setEditingMyAnswer(false);
      setEditAnswerText('');
    };
    const handleSaveMyAnswer = async () => {
      if (
        !canEditMyAnswer ||
        !myAnswer ||
        savingMyAnswerRef.current
      ) {
        return;
      }
      const text = editAnswerText.trim();
      if (text.length < 10) {
        Alert.alert(
          t('dharmaLocal.invalid_answer'),
          t('dharmaLocal.please_enter_at_least_10_characters')
        );
        return;
      }
      if (text.length > 2000) {
        Alert.alert(
          t('dharmaLocal.answer_too_long'),
          t('dharmaLocal.your_answer_must_not_exceed_2000_characters')
        );
        return;
      }
      if (text === myAnswer.answer.trim()) {
        Alert.alert(t('dharmaLocal.no_answer_changes', {
          defaultValue: 'No changes were made.'
        }));
        return;
      }
      const requestId = requestRef.current;
      const session = myAnswerSessionRef.current;
      const revision = myAnswer.revision;
      const answerId = myAnswer.id;
      const save = async () => {
        if (savingMyAnswerRef.current) return;
        if (
          !session ||
          requestId !== requestRef.current ||
          myAnswerSessionRef.current !== session
        ) {
          return;
        }
        savingMyAnswerRef.current = true;
        setSavingMyAnswer(true);
        Keyboard.dismiss();
        try {
          const token = await getToken();
          if (
            token !== session ||
            requestId !== requestRef.current
          ) {
            return;
          }
          const result = await editMyDharmaAnswer(
            questionId,
            text,
            revision,
            session
          );
          const latestToken = await getToken();
          if (
            latestToken !== session ||
            requestId !== requestRef.current
          ) {
            return;
          }
          if (
            !result.success ||
            !result.answer ||
            result.answer.id !== answerId ||
            result.answer.question_id !== questionId
          ) {
            throw new Error('Failed to update your answer');
          }
          setMyAnswer(result.answer);
          setEditingMyAnswer(false);
          setEditAnswerText('');
          // Immediately remove the old approved public version.
          setAnswers(previous =>
            previous.filter(item => item.id !== answerId)
          );
          await loadQuestion(true);
          Alert.alert(
            t('dharmaLocal.answer_submitted'),
            t('dharmaLocal.your_answer_has_been_submitted_for_temple_admin_review_it_will_appear_publicly_after_approval')
          );
        } catch (error) {
          if (
            requestId === requestRef.current &&
            myAnswerSessionRef.current === session
          ) {
            const message = getErrorMessage(error);
            if (message.toLowerCase().includes('answer has changed')) {
              setMyAnswerReady(false);
              Alert.alert(
                t('dharmaLocal.answer_revision_conflict', {
                  defaultValue: 'Your answer has changed. Refresh and review it before saving again.'
                })
              );
            } else {
              Alert.alert(
                t('dharmaLocal.submission_failed'),
                localizeDharmaError(message)
              );
            }
          }
        } finally {
          savingMyAnswerRef.current = false;
          setSavingMyAnswer(false);
        }
      };
      Alert.alert(
        t('dharmaLocal.save_answer_changes', {
          defaultValue: 'Save Changes'
        }),
        t('dharmaLocal.answer_reapproval_notice', {
          defaultValue: 'Your edited answer will require temple admin approval before becoming publicly visible again.'
        }),
        [
          {
            text: t('dharmaLocal.cancel'),
            style: 'cancel',
          },
          {
            text: t('dharmaLocal.save_answer_changes', {
              defaultValue: 'Save Changes'
            }),
            onPress: () => { void save(); },
          },
        ]
      );
    };
    const handleSubmitAnswer = async () => {
      Keyboard.dismiss();
      if (
        submittingRef.current ||
        savingMyAnswerRef.current ||
        !question ||
        !myAnswerReady ||
        myAnswerQuestionId !== questionId ||
        myAnswer !== null
      ) {
        return;
      }

      if (isFull) {
        Alert.alert(t('dharmaLocal.answers_full'), t('dharmaLocal.this_question_has_reached_the_maximum_number_of_community_answer_submissions')
        );
        return;
      }

      const text = answerText.trim();

      if (text.length < 10) {
        Alert.alert(t('dharmaLocal.invalid_answer'), t('dharmaLocal.please_enter_at_least_10_characters')
        );
        return;
      }

      if (text.length > 2000) {
        Alert.alert(t('dharmaLocal.answer_too_long'), t('dharmaLocal.your_answer_must_not_exceed_2000_characters')
        );
        return;
      }

      submittingRef.current = true;
      setSubmitting(true);

      try {
        const session = myAnswerSessionRef.current;
        if (!session || (await getToken()) !== session) {
          return;
        }
        const response = await submitDharmaAnswer(
          questionId,
          text,
          session
        ) as {
          success: boolean;
          message?: string;
        };

        if (!response.success) {
          throw new Error(
            response.message ||
            'Unable to submit answer.'
          );
        }

        setAnswerText('');

        await loadQuestion(true);

        Alert.alert(t('dharmaLocal.answer_submitted'), t('dharmaLocal.your_answer_has_been_submitted_for_temple_admin_review_it_will_appear_publicly_after_approval')
        );
      } catch (err) {
        const message = getErrorMessage(err);
        const normalizedMessage = message
          .trim()
          .toLowerCase()
          .replace(/[.!]+$/, '');
        if (
          normalizedMessage ===
          'you have already answered this question'
        ) {
          Alert.alert(
            t('dharmaLocal.already_answered'),
            t('dharmaLocal.you_have_already_answered_this_question')
          );
        } else {
          Alert.alert(
            t('dharmaLocal.submission_failed'),
            localizeDharmaError(message)
          );
        }
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    };

    // ========================================
    // HELPFUL VOTES
    // ========================================

    const handleHelpful = async (answerId: number) => {
      if (votingRef.current.has(answerId)) {
        return;
      }

      votingRef.current.add(answerId);

      setVotingIds((previous) => [
        ...previous,
        answerId,
      ]);

      try {
        const response =
          await toggleDharmaHelpful(answerId) as {
            success: boolean;
            helpfulCount?: number;
            helpful_count?: number;
            voted?: boolean;
            isHelpful?: boolean;
            message?: string;
          };

        if (!response.success) {
          throw new Error(
            response.message ||
            'Unable to update helpful vote.'
          );
        }

        const count =
          response.helpfulCount ??
          response.helpful_count;

        if (typeof count === 'number') {
          setAnswers((previous) =>
            previous.map((answer) =>
              answer.id === answerId
                ? {
                    ...answer,
                    helpful_count: count,
                  }
                : answer
            )
          );
        } else {
          await loadQuestion(true);
        }

        const voted =
          response.voted ?? response.isHelpful;

        if (typeof voted === 'boolean') {
          setVotedIds((previous) =>
            voted
              ? [
                  ...previous.filter(
                    (id) => id !== answerId
                  ),
                  answerId,
                ]
              : previous.filter(
                  (id) => id !== answerId
                )
          );
        }
      } catch (err) {
        Alert.alert(t('dharmaLocal.unable_to_vote'),
          localizeDharmaError(getErrorMessage(err))
        );
      } finally {
        votingRef.current.delete(answerId);

        setVotingIds((previous) =>
          previous.filter((id) => id !== answerId)
        );
      }
    };

    // PART 2 CONTINUES HERE

    // ========================================
    // RENDER ANSWER CARD
    // ========================================

    const renderAnswer = (
      item: DharmaAnswer,
      index: number
    ) => {
      const official =
        item.answer_type === 'official';

      const voted = votedIds.includes(item.id);
      const voting = votingIds.includes(item.id);

      return (
        <View
          key={item.id}
          style={[
            styles.answerCard,
            official && styles.officialCard,
          ]}
        >
          {/* ANSWER AUTHOR */}

          <View style={styles.answerTopRow}>
            <View style={styles.avatar}>
              <Ionicons
                name={
                  official
                    ? 'shield-checkmark'
                    : 'person'
                }
                size={20}
                color={
                  official
                    ? COLORS.green
                    : COLORS.maroon
                }
              />
            </View>

            <View style={styles.answerAuthorInfo}>
              <Text style={styles.answerAuthor}>
                {official
                  ? t('dharmaLocal.temple_administration')
                  : item.devotee_name || t('dharmaLocal.devotee')}
              </Text>

              <Text style={styles.answerDate}>
                {formatDate(item.created_at)}
              </Text>
            </View>

            {!official && (
              <View style={styles.answerNumber}>
                <Text style={styles.answerNumberText}>
                  #{index + 1}
                </Text>
              </View>
            )}
          </View>

          {/* OFFICIAL VERIFICATION */}

          {official && (
            <View style={styles.verifiedRow}>
              <Ionicons
                name="shield-checkmark"
                size={16}
                color={COLORS.green}
              />

              <Text style={styles.verifiedText}>{t('dharmaLocal.official_temple_answer_verified')}</Text>
            </View>
          )}

          {/* ANSWER CONTENT */}

          <Text style={styles.answerBody}>
            {item.answer}
          </Text>

          {/* HELPFUL VOTE */}

          <TouchableOpacity
            style={styles.helpfulButton}
            onPress={() => handleHelpful(item.id)}
            disabled={voting}
            accessibilityLabel={t('dharmaLocal.mark_answer_as_helpful')}
          >
            {voting ? (
              <ActivityIndicator
                size="small"
                color={COLORS.maroon}
              />
            ) : (
              <Ionicons
                name={
                  voted
                    ? 'thumbs-up'
                    : 'thumbs-up-outline'
                }
                size={17}
                color={
                  voted
                    ? COLORS.maroon
                    : COLORS.muted
                }
              />
            )}

            <Text
              style={[
                styles.helpfulText,
                voted && {
                  color: COLORS.maroon,
                },
              ]}
            >
              {t('dharmaLocal.helpful_count', { count: Number(item.helpful_count ?? 0) })}
            </Text>
          </TouchableOpacity>

          {/* REPORT ANSWER */}

          <TouchableOpacity
            style={styles.reportAnswerButton}
            onPress={() => openAnswerReport(item.id)}
            accessibilityLabel={t('dharmaLocal.report_answer')}
          >
            <Ionicons
              name="flag-outline"
              size={15}
              color={COLORS.muted}
            />

            <Text style={styles.reportButtonText}>{t('dharmaLocal.report_answer')}</Text>
          </TouchableOpacity>          {item.answer_type === 'community' &&
            item.can_block === true && (
              <TouchableOpacity
                style={styles.reportAnswerButton}
                disabled={blockingUser}
                accessibilityRole="button"
                accessibilityLabel={safety[0]}
                onPress={() => {
                  void confirmDharmaBlock('answer', item.id);
                }}
              >
                <Ionicons
                  name="ban-outline"
                  size={16}
                  color={COLORS.maroon}
                />
                <Text style={styles.reportButtonText}>
                  {safety[0]}
                </Text>
              </TouchableOpacity>
            )}
        </View>
      );
    };

    // ========================================
    // MAIN SCREEN UI
    // ========================================

    return (
      <SafeAreaView style={styles.container}>

        {/* HEADER */}

        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
            accessibilityLabel={t('dharmaLocal.go_back')}
          >
            <Ionicons
              name="arrow-back"
              size={23}
              color={COLORS.maroon}
            />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>{t('dharmaLocal.dharma_sandeham')}</Text>

          <View style={{ width: 40 }} />
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={
            Platform.OS === 'ios'
              ? 'padding'
              : 'height'
          }
          keyboardVerticalOffset={0}
        >

          {/* LOADING */}

          {loading && !question ? (
            <View style={styles.centerState}>
              <ActivityIndicator
                size="large"
                color={COLORS.maroon}
              />

              <Text style={styles.stateText}>{t('dharmaLocal.loading_question')}</Text>
            </View>

          ) : error && !question ? (

            /* ERROR STATE */

            <View style={styles.centerState}>
              <Ionicons
                name="alert-circle-outline"
                size={38}
                color={COLORS.gold}
              />

              <Text style={styles.stateText}>
                {error ? localizeDharmaError(error) : ""}
              </Text>

              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => loadQuestion()}
              >
                <Text style={styles.retryText}>{t('dharmaLocal.try_again')}</Text>
              </TouchableOpacity>
            </View>

          ) : (

            /* MAIN CONTENT */

            <ScrollView
              ref={scrollRef}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
              contentContainerStyle={[
                styles.content,
                { paddingBottom: keyboardVisible ? 180 : 80 },
              ]}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() =>
                    loadQuestion(true)
                  }
                  colors={[COLORS.maroon]}
                  tintColor={COLORS.maroon}
                />
              }
            >

              {question && (
                <>

                  {/* QUESTION CARD */}

                  <View style={styles.questionCard}>

                    <View style={styles.categoryBadge}>
                      <Text style={styles.categoryText}>
                        {question.category_name ||
                          t('dharmaLocal.general_questions')}
                      </Text>
                    </View>

                    <Text style={styles.questionTitle}>
                      {question.title}
                    </Text>

                    {!!question.description && (
                      <Text
                        style={styles.questionDescription}
                      >
                        {question.description}
                      </Text>
                    )}

                    {/* REPORT QUESTION BUTTON */}

                    <TouchableOpacity
                      style={styles.reportQuestionButton}
                      onPress={openQuestionReport}
                      accessibilityLabel={t('dharmaLocal.report_question')}
                    >
                      <Ionicons
                        name="flag-outline"
                        size={16}
                        color={COLORS.muted}
                      />

                      <Text style={styles.reportButtonText}>{t('dharmaLocal.report_question')}</Text>
                    </TouchableOpacity>

                                        {question.can_block === true && (
                      <TouchableOpacity
                        style={styles.reportQuestionButton}
                        disabled={blockingUser}
                        accessibilityRole="button"
                        accessibilityLabel={safety[0]}
                        onPress={() => {
                          void confirmDharmaBlock('question', question.id);
                        }}
                      >
                        <Ionicons
                          name="ban-outline"
                          size={16}
                          color={COLORS.maroon}
                        />
                        <Text style={styles.reportButtonText}>
                          {safety[0]}
                        </Text>
                      </TouchableOpacity>
                    )}
                    {/* QUESTION AUTHOR */}

                    <View style={styles.authorRow}>
                      <Ionicons
                        name="person-circle-outline"
                        size={22}
                        color={COLORS.gold}
                      />

                      <Text style={styles.authorText}>
                        {t('dharmaLocal.asked_by_name', { name: question.devotee_name || t('dharmaLocal.devotee') })}
                      </Text>

                      <Text style={styles.dateText}>
                        {formatDate(question.created_at)}
                      </Text>
                    </View>
                  </View>

                  {/* OFFICIAL TEMPLE ANSWERS */}

                  {officialAnswers.length > 0 && (
                    <View style={styles.officialSection}>

                      <Text style={styles.sectionTitle}>{t('dharmaLocal.official_temple_guidance')}</Text>

                      <Text style={styles.sectionSubtitle}>{t('dharmaLocal.verified_answers_from_temple_administration')}</Text>

                      <View style={{ marginTop: 16 }}>
                        {officialAnswers.map(
                          (item, index) =>
                            renderAnswer(item, index)
                        )}
                      </View>
                    </View>
                  )}

                  {/* COMMUNITY ANSWERS HEADER */}

                  <View style={styles.answersHeader}>
                    <View>
                      <Text style={styles.sectionTitle}>{t('dharmaLocal.community_answers')}</Text>

                      <Text style={styles.sectionSubtitle}>{t('dharmaLocal.shared_by_fellow_devotees')}</Text>
                    </View>

                    <View style={styles.answerCountBadge}>
                      <Text style={styles.answerCountText}>
                        {slotsUsed}/{maxAnswers}
                      </Text>
                    </View>
                  </View>

                  {/* ANSWER PROGRESS */}

                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${
                            Math.min(
                              100,
                              (slotsUsed / maxAnswers) *
                                100
                            )
                          }%`,
                        },
                      ]}
                    />
                  </View>

                  <Text style={styles.remainingText}>
                    {isFull
                      ? t('dharmaLocal.all_community_answer_submission_slots_are_occupied')
                      : t('dharmaLocal.count_community_answer_submission_slots_remain', { count: remaining })}
                  </Text>

                  {/* COMMUNITY ANSWER CARDS */}

                  {communityAnswers.length === 0 ? (
                    <View style={styles.noAnswers}>
                      <Ionicons
                        name="chatbubble-outline"
                        size={29}
                        color={COLORS.gold}
                      />

                      <Text style={styles.noAnswersText}>{t('dharmaLocal.no_approved_community_answers_yet')}</Text>

                      <Text style={styles.sectionSubtitle}>{t('dharmaLocal.be_the_first_to_share_your_knowledge')}</Text>
                    </View>
                  ) : (
                    communityAnswers.map(
                      (item, index) =>
                        renderAnswer(item, index)
                    )
                  )}

                  {/* PART 3 CONTINUES HERE */}

                  {/* ========================================
                      SHARE YOUR ANSWER
                  ======================================== */}

                                   {/* PRIVATE OWN ANSWER */}
                  {currentUserId !== null &&
                    myAnswerReady &&
                    myAnswerQuestionId === questionId &&
                    myAnswer && (
                    <View style={styles.answerCard}>
                      <Text style={styles.sectionTitle}>
                        {t('dharmaLocal.my_answer', {
                          defaultValue: 'My Answer'
                        })}
                      </Text>
                      <Text style={{
                        fontWeight: '700',
                        marginVertical: 12,
                        color:
                          myAnswer.status === 'approved'
                            ? COLORS.green
                            : myAnswer.status === 'pending'
                              ? '#946B16'
                              : COLORS.maroon,
                      }}>
                        {t('dharmaLocal.answer_status_' + myAnswer.status, {
                          defaultValue: ({
                            approved: 'Approved',
                            pending: 'Pending Approval',
                            rejected: 'Rejected',
                            hidden: 'Hidden',
                          })[myAnswer.status]
                        })}
                      </Text>
                      {myAnswer.status === 'rejected' &&
                        typeof myAnswer.rejection_reason === 'string' &&
                        myAnswer.rejection_reason.trim().length > 0 && (
                          <View style={{
                            backgroundColor: '#FFF1F1',
                            borderColor: '#E9C3C3',
                            borderWidth: 1,
                            borderRadius: 10,
                            padding: 12,
                            marginBottom: 14,
                          }}>
                            <Text style={{
                              color: '#8B3030',
                              fontSize: 14,
                              fontWeight: '700',
                              marginBottom: 6,
                            }}>
                              {t('dharmaLocal.rejection_reason', {
                                defaultValue: 'Rejection Reason'
                              })}
                            </Text>
                            <Text
                              selectable
                              style={{
                                color: '#603030',
                                fontSize: 14,
                                lineHeight: 21,
                              }}
                            >
                              {myAnswer.rejection_reason}
                            </Text>
                          </View>
                        )}
                      {editingMyAnswer && canEditMyAnswer ? (
                        <>
                          <TextInput
                            style={styles.answerInput}
                            multiline
                            textAlignVertical="top"
                            value={editAnswerText}
                            onChangeText={setEditAnswerText}
                            maxLength={2000}
                            editable={!savingMyAnswer}
                          />
                          <Text style={styles.characterCount}>
                            {editAnswerText.length}/2000
                          </Text>
                          <TouchableOpacity
                            style={[
                              styles.submitButton,
                              savingMyAnswer && styles.disabledButton,
                            ]}
                            disabled={savingMyAnswer}
                            onPress={handleSaveMyAnswer}
                          >
                            {savingMyAnswer ? (
                              <ActivityIndicator color={COLORS.white} />
                            ) : (
                              <Ionicons
                                name="checkmark-circle-outline"
                                size={20}
                                color={COLORS.white}
                              />
                            )}
                            <Text style={styles.submitButtonText}>
                              {savingMyAnswer
                                ? t('dharmaLocal.submitting')
                                : t('dharmaLocal.save_answer_changes', {
                                    defaultValue: 'Save Changes'
                                  })}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            disabled={savingMyAnswer}
                            onPress={cancelEditingMyAnswer}
                            style={{
                              padding: 15,
                              alignItems: 'center',
                            }}
                          >
                            <Text style={{
                              color: COLORS.maroon,
                              fontWeight: '700',
                            }}>
                              {t('dharmaLocal.cancel')}
                            </Text>
                          </TouchableOpacity>
                        </>
                      ) : (
                        <>
                          <Text style={styles.answerBody}>
                            {myAnswer.answer}
                          </Text>
                          {canEditMyAnswer && (
                            <TouchableOpacity
                              style={styles.submitButton}
                              onPress={startEditingMyAnswer}
                              disabled={savingMyAnswer}
                            >
                              <Ionicons
                                name="pencil-outline"
                                size={19}
                                color={COLORS.white}
                              />
                              <Text style={styles.submitButtonText}>
                                {t('dharmaLocal.edit_my_answer', {
                                  defaultValue: 'Edit My Answer'
                                })}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </>
                      )}
                      <Text style={{
                        ...styles.sectionSubtitle,
                        marginTop: 12,
                        lineHeight: 19,
                      }}>
                        {myAnswer.status === 'hidden'
                          ? t('dharmaLocal.answer_editing_unavailable', {
                              defaultValue: 'Editing is unavailable for hidden answers.'
                            })
                          : t('dharmaLocal.answer_reapproval_notice', {
                              defaultValue: 'Your edited answer will require temple admin approval before becoming publicly visible again.'
                            })}
                      </Text>
                    </View>
                  )}
                  {currentUserId !== null &&
                    !myAnswerReady &&
                    !loading &&
                    !refreshing && (
                    <View style={styles.answerCard}>
                      <Text style={styles.sectionSubtitle}>
                        {myAnswerFailed
                          ? t('dharmaLocal.my_answer_load_failed', {
                              defaultValue: 'Unable to load your answer. Please try again.'
                            })
                          : t('dharmaLocal.answer_revision_conflict', {
                              defaultValue: 'Refresh your answer before continuing.'
                            })}
                      </Text>
                      <TouchableOpacity
                        style={[styles.retryButton, { marginTop: 12 }]}
                        onPress={() => {
                          setEditingMyAnswer(false);
                          setEditAnswerText('');
                          void loadQuestion(true);
                        }}
                      >
                        <Text style={styles.retryText}>
                          {t('dharmaLocal.try_again')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  {currentUserId !== null &&
                    myAnswerReady &&
                    myAnswerQuestionId === questionId &&
                    myAnswer === null &&
                    Number(question.user_id) !== currentUserId && (
    <View
      style={styles.submitSection}
      onLayout={(event) => {
        answerSectionY.current = event.nativeEvent.layout.y;
      }}
    >
                    <Text style={styles.sectionTitle}>{t('dharmaLocal.share_your_answer')}</Text>

                    <Text style={styles.sectionSubtitle}>{t('dharmaLocal.help_another_devotee_by_sharing_your_knowledge')}</Text>

                    {isFull ? (
                      <View style={styles.fullNotice}>
                        <Ionicons
                          name="lock-closed-outline"
                          size={20}
                          color={COLORS.maroon}
                        />

                        <Text style={styles.fullNoticeText}>
                          {t('dharmaLocal.this_question_has_reached_the_maximum_of_count_community_answer_submissions', { count: maxAnswers })}
                        </Text>
                      </View>
                    ) : (
                      <>
                        <TextInput
                          style={styles.answerInput}
                          onFocus={scrollToAnswer}
                          scrollEnabled
                          multiline
                          textAlignVertical="top"
                          placeholder={t('dharmaLocal.write_your_answer_here')}
                          placeholderTextColor={COLORS.muted}
                          value={answerText}
                          onChangeText={setAnswerText}
                          maxLength={2000}
                          editable={!submitting}
                        />

                        {keyboardVisible && (
                          <TouchableOpacity
                            style={styles.doneTypingButton}
                            onPress={() => Keyboard.dismiss()}
                            activeOpacity={0.85}
                          >
                            <Ionicons
                              name="checkmark-circle-outline"
                              size={19}
                              color={COLORS.white}
                            />
                            <Text style={styles.doneTypingText}>{t('dharmaLocal.done_typing')}</Text>
                          </TouchableOpacity>
                        )}

                        <Text style={styles.characterCount}>
                          {answerText.length}/2000
                        </Text>

                        <TouchableOpacity
                          style={[
                            styles.submitButton,
                            submitting &&
                              styles.disabledButton,
                          ]}
                          onPress={handleSubmitAnswer}
                          disabled={submitting}
                          activeOpacity={0.85}
                        >
                          {submitting ? (
                            <ActivityIndicator
                              color={COLORS.white}
                            />
                          ) : (
                            <Ionicons
                              name="send-outline"
                              size={19}
                              color={COLORS.white}
                            />
                          )}

                          <Text
                            style={styles.submitButtonText}
                          >
                            {submitting
                              ? t('dharmaLocal.submitting')
                              : t('dharmaLocal.submit_answer')}
                          </Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                   )}

                  {/* ========================================
                      DISCLAIMER
                  ======================================== */}

                  <View style={styles.disclaimer}>
                    <Ionicons
                      name="information-circle-outline"
                      size={19}
                      color={COLORS.maroon}
                    />

                    <Text style={styles.disclaimerText}>{t('dharmaLocal.community_answers_represent_individual_devotees_knowledge_for_official_temple_procedures_please_follow_temple_authority_guidance_all_community_answers_require_admin_approval')}</Text>
                  </View>

                </>
              )}
            </ScrollView>
          )}
        </KeyboardAvoidingView>

        {/* ========================================
            REPORT DIALOG
        ======================================== */}

        <ReportDialog
          visible={reportTarget !== null}
          target={reportTarget}
          onClose={closeReport}
        />

      </SafeAreaView>
    );
  }

  // ========================================
  // COMPLETE STYLES
  // ========================================

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: COLORS.background,
    },

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
    },

    backButton: {
      width: 40,
      height: 40,
      justifyContent: 'center',
      alignItems: 'center',
    },

    headerTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: COLORS.maroon,
    },

    content: {
      padding: 18,
      paddingBottom: 60,
    },

    questionCard: {
      backgroundColor: COLORS.white,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: COLORS.border,
      padding: 20,
      marginBottom: 25,
    },

    categoryBadge: {
      alignSelf: 'flex-start',
      backgroundColor: COLORS.cream,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 12,
      marginBottom: 15,
    },

    categoryText: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.maroon,
    },

    questionTitle: {
      fontSize: 21,
      lineHeight: 31,
      fontWeight: '800',
      color: COLORS.text,
      marginBottom: 12,
    },

    questionDescription: {
      fontSize: 14,
      lineHeight: 23,
      color: COLORS.muted,
      marginBottom: 20,
    },

    // ========================================
    // REPORT QUESTION BUTTON
    // ========================================

    reportQuestionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 7,
      marginBottom: 15,
      paddingVertical: 7,
    },

    reportButtonText: {
      color: COLORS.muted,
      fontSize: 12,
      fontWeight: '600',
    },

    authorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      borderTopWidth: 1,
      borderTopColor: COLORS.border,
      paddingTop: 14,
    },

    authorText: {
      flex: 1,
      fontSize: 12,
      color: COLORS.text,
      fontWeight: '600',
    },

    dateText: {
      fontSize: 11,
      color: COLORS.muted,
    },

    // ========================================
    // SECTION HEADINGS
    // ========================================

    answersHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 15,
    },

    sectionTitle: {
      fontSize: 19,
      fontWeight: '800',
      color: COLORS.maroon,
    },

    sectionSubtitle: {
      fontSize: 12,
      color: COLORS.muted,
      marginTop: 5,
    },

    answerCountBadge: {
      backgroundColor: COLORS.cream,
      borderRadius: 15,
      paddingHorizontal: 15,
      paddingVertical: 9,
    },

    answerCountText: {
      color: COLORS.maroon,
      fontWeight: '800',
      fontSize: 14,
    },

    progressTrack: {
      height: 8,
      backgroundColor: '#EDE4D8',
      borderRadius: 10,
      overflow: 'hidden',
    },

    progressFill: {
      height: '100%',
      backgroundColor: COLORS.gold,
      borderRadius: 10,
    },

    remainingText: {
      fontSize: 12,
      color: COLORS.muted,
      marginTop: 9,
      marginBottom: 20,
    },

    // ========================================
    // ANSWER CARDS
    // ========================================

    answerCard: {
      backgroundColor: COLORS.white,
      borderRadius: 18,
      padding: 18,
      marginBottom: 13,
      borderWidth: 1,
      borderColor: COLORS.border,
    },

    officialCard: {
      borderColor: COLORS.green,
      borderWidth: 1.5,
    },

    officialSection: {
      marginBottom: 25,
    },

    answerTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 15,
    },

    avatar: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: COLORS.cream,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 11,
    },

    answerAuthorInfo: {
      flex: 1,
    },

    answerAuthor: {
      fontSize: 14,
      fontWeight: '800',
      color: COLORS.text,
    },

    answerDate: {
      fontSize: 11,
      color: COLORS.muted,
      marginTop: 4,
    },

    answerNumber: {
      backgroundColor: COLORS.cream,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
    },

    answerNumberText: {
      color: COLORS.maroon,
      fontSize: 12,
      fontWeight: '800',
    },

    answerBody: {
      fontSize: 14,
      lineHeight: 23,
      color: COLORS.text,
      marginBottom: 15,
    },

    verifiedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 12,
    },

    verifiedText: {
      fontSize: 12,
      color: COLORS.green,
      fontWeight: '700',
    },

    // ========================================
    // HELPFUL VOTES
    // ========================================

    helpfulButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      borderTopWidth: 1,
      borderTopColor: COLORS.border,
      paddingTop: 13,
    },

    helpfulText: {
      fontSize: 12,
      color: COLORS.muted,
      fontWeight: '600',
    },

    // ========================================
    // REPORT ANSWER BUTTON
    // ========================================

    reportAnswerButton: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 7,
      marginTop: 12,
      paddingVertical: 5,
    },

    // ========================================
    // ANSWER SUBMISSION
    // ========================================

    submitSection: {
      marginTop: 20,
      marginBottom: 25,
    },

    answerInput: {
      backgroundColor: COLORS.white,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: 15,
      height: 150,
      padding: 15,
      marginTop: 18,
      color: COLORS.text,
      fontSize: 14,
    },

    characterCount: {
      textAlign: 'right',
      color: COLORS.muted,
      fontSize: 11,
      marginTop: 7,
      marginBottom: 15,
    },

    doneTypingButton: {
      backgroundColor: COLORS.gold,
      borderRadius: 12,
      paddingVertical: 12,
      marginTop: 12,


      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    doneTypingText: {
      color: COLORS.white,
      fontSize: 14,
      fontWeight: '700',
    },



    submitButton: {
      backgroundColor: COLORS.maroon,
      borderRadius: 15,
      paddingVertical: 17,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },

    disabledButton: {
      opacity: 0.6,
    },

    submitButtonText: {
      color: COLORS.white,
      fontWeight: '800',
      fontSize: 15,
    },

    fullNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: COLORS.cream,
      padding: 17,
      borderRadius: 15,
      marginTop: 18,
    },

    fullNoticeText: {
      flex: 1,
      color: COLORS.maroon,
      fontSize: 13,
      lineHeight: 21,
    },

    // ========================================
    // DISCLAIMER
    // ========================================

    disclaimer: {
      flexDirection: 'row',
      gap: 10,
      backgroundColor: COLORS.cream,
      borderRadius: 14,
      padding: 15,
    },

    disclaimerText: {
      flex: 1,
      fontSize: 12,
      lineHeight: 19,
      color: COLORS.maroon,
    },

    // ========================================
    // LOADING / ERROR STATES
    // ========================================

    centerState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 25,
      gap: 14,
    },

    stateText: {
      color: COLORS.muted,
      fontSize: 14,
      textAlign: 'center',
    },

    retryButton: {
      backgroundColor: COLORS.maroon,
      borderRadius: 12,
      paddingHorizontal: 22,
      paddingVertical: 12,
    },

    retryText: {
      color: COLORS.white,
      fontWeight: '700',
    },

    // ========================================
    // EMPTY ANSWERS
    // ========================================

    noAnswers: {
      alignItems: 'center',
      padding: 24,
      marginBottom: 15,
      gap: 7,
      backgroundColor: COLORS.white,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: COLORS.border,
    },

    noAnswersText: {
      color: COLORS.maroon,
      fontWeight: '700',
      fontSize: 13,
      textAlign: 'center',
    },
  });
