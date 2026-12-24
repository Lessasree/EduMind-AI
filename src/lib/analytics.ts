import type { AggregatedTopicStat, QuizAttempt } from '../types/index.ts';

export function computeTopicStats(attempts: QuizAttempt[]): AggregatedTopicStat[] {
  const map = new Map<string, { topic: string; correct: number; total: number }>();

  for (const attempt of attempts) {
    for (const ans of attempt.answers ?? []) {
      const label = (ans.topic || attempt.subject || 'General').trim();
      const key = label.toLowerCase();
      const existing = map.get(key) ?? { topic: label, correct: 0, total: 0 };
      existing.total += 1;
      if (ans.isCorrect) existing.correct += 1;
      map.set(key, existing);
    }
  }

  return Array.from(map.values())
    .map((entry) => {
      const accuracy = entry.total > 0 ? Math.round((entry.correct / entry.total) * 100) : 0;
      const status: AggregatedTopicStat['status'] =
        accuracy < 65 ? 'Needs Focus' : accuracy < 85 ? 'Developing' : 'Strong';
      return {
        topic: entry.topic,
        correct: entry.correct,
        total: entry.total,
        missed: entry.total - entry.correct,
        accuracy,
        status,
      };
    })
    .sort((a, b) => a.accuracy - b.accuracy || b.missed - a.missed);
}

export function getRecentMisses(attempts: QuizAttempt[], maxCount = 12) {
  const misses: Array<{ question: string; topic: string; correctAnswer: string }> = [];
  for (const attempt of attempts) {
    for (const ans of attempt.answers ?? []) {
      if (!ans.isCorrect) {
        misses.push({
          question: ans.question,
          topic: ans.topic || attempt.subject,
          correctAnswer: ans.options?.[ans.correctIndex] || '',
        });
      }
      if (misses.length >= maxCount) return misses;
    }
  }
  return misses;
}
