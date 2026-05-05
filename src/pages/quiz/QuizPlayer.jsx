import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '@/api/apiClient';
import { useQuery } from '@tanstack/react-query';

// ── Confetti burst ────────────────────────────────────────────────────────────
function Confetti({ active }) {
  if (!active) return null;
  const pieces = Array.from({ length: 24 }, (_, i) => i);
  const colors = ['#ffde59', '#002d72', '#ff6b6b', '#51cf66', '#339af0', '#ff922b'];
  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {pieces.map((i) => (
        <div
          key={i}
          className="absolute w-3 h-3 rounded-sm animate-bounce"
          style={{
            background: colors[i % colors.length],
            left: `${(i * 4.1) % 100}%`,
            top: `${Math.random() * 40}%`,
            animationDelay: `${(i * 0.07).toFixed(2)}s`,
            animationDuration: `${0.6 + (i % 5) * 0.15}s`,
            transform: `rotate(${i * 37}deg)`,
          }}
        />
      ))}
    </div>
  );
}

// ── Big star feedback overlay ────────────────────────────────────────────────
function FeedbackBanner({ message, isSuccess, onNext }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
      <div className={`rounded-3xl p-10 max-w-sm w-full mx-6 text-center shadow-2xl border-4 ${
        isSuccess ? 'bg-green-50 border-green-400' : 'bg-amber-50 border-amber-400'
      }`}>
        <div className="text-7xl mb-4">{isSuccess ? '🌟' : '🔄'}</div>
        <p className="text-2xl font-black mb-6" style={{ color: isSuccess ? '#166534' : '#92400e' }}>
          {message}
        </p>
        <button
          onClick={onNext}
          className="px-10 py-4 rounded-2xl text-xl font-black text-white shadow-lg active:scale-95 transition-transform"
          style={{ background: isSuccess ? '#166534' : '#d97706' }}
        >
          {isSuccess ? 'Next! ➡️' : 'Try Again! 🔄'}
        </button>
      </div>
    </div>
  );
}

// ── Categorization Interaction ───────────────────────────────────────────────
function CategorizationQuestion({ question, onAnswer }) {
  const [placed, setPlaced] = useState({});
  const [dragItem, setDragItem] = useState(null);
  const items = question.items || [];
  const categories = question.categories || [];
  const unplaced = items.filter(item => !placed[item]);

  const handleDrop = (cat) => {
    if (!dragItem) return;
    setPlaced(p => ({ ...p, [dragItem]: cat }));
    setDragItem(null);
  };

  const handleSubmit = () => {
    if (Object.keys(placed).length < items.length) return;
    const correct = items.every(item => placed[item] === question.correct_mapping?.[item]);
    onAnswer(correct);
  };

  return (
    <div className="space-y-6">
      {/* Unplaced items */}
      <div className="min-h-[80px] flex flex-wrap gap-3 justify-center p-4 bg-white/60 rounded-2xl border-2 border-dashed border-primary/30">
        {unplaced.length === 0 ? (
          <p className="text-muted-foreground text-sm self-center">All placed! 🎉</p>
        ) : (
          unplaced.map(item => (
            <div
              key={item}
              draggable
              onDragStart={() => setDragItem(item)}
              onClick={() => setDragItem(dragItem === item ? null : item)}
              className={`px-5 py-3 rounded-2xl text-lg font-bold cursor-grab active:cursor-grabbing shadow-md border-2 transition-all select-none ${
                dragItem === item
                  ? 'border-primary scale-105 bg-primary text-primary-foreground'
                  : 'bg-white border-border text-foreground hover:border-primary'
              }`}
            >
              {item}
            </div>
          ))
        )}
      </div>

      {/* Category drop zones */}
      <div className="grid grid-cols-2 gap-4">
        {categories.map((cat, ci) => {
          const catColors = [
            { bg: 'bg-blue-100', border: 'border-blue-400', text: 'text-blue-800', badge: 'bg-blue-400' },
            { bg: 'bg-purple-100', border: 'border-purple-400', text: 'text-purple-800', badge: 'bg-purple-400' },
          ];
          const col = catColors[ci % catColors.length];
          const placedHere = items.filter(i => placed[i] === cat);
          return (
            <div
              key={cat}
              onDragOver={e => e.preventDefault()}
              onDrop={() => handleDrop(cat)}
              onClick={() => dragItem && handleDrop(cat)}
              className={`min-h-[130px] rounded-2xl border-4 p-3 flex flex-col gap-2 cursor-pointer transition-all ${col.bg} ${col.border}`}
            >
              <div className={`text-center py-1 px-3 rounded-xl text-sm font-black text-white ${col.badge}`}>{cat}</div>
              {placedHere.map(item => (
                <div
                  key={item}
                  onClick={e => { e.stopPropagation(); setPlaced(p => { const n = {...p}; delete n[item]; return n; }); }}
                  className="px-3 py-2 bg-white rounded-xl text-sm font-bold text-center shadow cursor-pointer hover:line-through"
                >
                  {item}
                </div>
              ))}
            </div>
          );
        })}
      </div>

      <button
        onClick={handleSubmit}
        disabled={Object.keys(placed).length < items.length}
        className="w-full py-5 rounded-2xl text-xl font-black text-white shadow-xl disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-transform"
        style={{ background: '#002d72' }}
      >
        ✅ Check My Answer!
      </button>
    </div>
  );
}

// ── Matching Interaction ─────────────────────────────────────────────────────
function MatchingQuestion({ question, onAnswer }) {
  const matches = question.matches || [];
  const lefts = matches.map(m => m.text);
  const rights = [...matches.map(m => m.match_text)].sort(() => Math.random() - 0.5);
  const [selected, setSelected] = useState(null);
  const [pairs, setPairs] = useState({});
  const paired = Object.keys(pairs);

  const handleLeft = (item) => {
    if (paired.includes(item)) return;
    setSelected({ side: 'left', val: item });
  };
  const handleRight = (item) => {
    if (Object.values(pairs).includes(item)) return;
    if (selected?.side === 'left') {
      setPairs(p => ({ ...p, [selected.val]: item }));
      setSelected(null);
    } else {
      setSelected({ side: 'right', val: item });
    }
  };

  const handleSubmit = () => {
    const correct = matches.every(m => pairs[m.text] === m.match_text);
    onAnswer(correct);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-3">
          <p className="text-center text-sm font-bold text-muted-foreground uppercase tracking-wide">Match from here 👇</p>
          {lefts.map(item => (
            <button
              key={item}
              onClick={() => handleLeft(item)}
              disabled={paired.includes(item)}
              className={`w-full py-4 px-4 rounded-2xl text-base font-bold border-4 transition-all ${
                paired.includes(item)
                  ? 'bg-green-100 border-green-400 text-green-700 opacity-70'
                  : selected?.side === 'left' && selected.val === item
                  ? 'bg-primary text-primary-foreground border-primary scale-105'
                  : 'bg-white border-border hover:border-primary'
              }`}
            >
              {item}
              {paired.includes(item) && <span className="ml-1">✅</span>}
            </button>
          ))}
        </div>
        <div className="space-y-3">
          <p className="text-center text-sm font-bold text-muted-foreground uppercase tracking-wide">To here 👇</p>
          {rights.map(item => (
            <button
              key={item}
              onClick={() => handleRight(item)}
              disabled={Object.values(pairs).includes(item)}
              className={`w-full py-4 px-4 rounded-2xl text-base font-bold border-4 transition-all ${
                Object.values(pairs).includes(item)
                  ? 'bg-amber-100 border-amber-400 text-amber-700 opacity-70'
                  : selected?.side === 'right' && selected.val === item
                  ? 'bg-secondary text-secondary-foreground border-secondary scale-105'
                  : 'bg-white border-border hover:border-secondary'
              }`}
            >
              {item}
              {Object.values(pairs).includes(item) && <span className="ml-1">🔗</span>}
            </button>
          ))}
        </div>
      </div>

      <button
        onClick={handleSubmit}
        disabled={paired.length < lefts.length}
        className="w-full py-5 rounded-2xl text-xl font-black text-white shadow-xl disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-transform"
        style={{ background: '#002d72' }}
      >
        ✅ Check My Answer!
      </button>
    </div>
  );
}

// ── Hot Spot Interaction ─────────────────────────────────────────────────────
function HotSpotQuestion({ question, pageImageUrl, onAnswer }) {
  const targets = question.hot_spot_targets || [];
  const [tapped, setTapped] = useState([]);

  const handleImageClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const hit = targets.find(t => {
      const dist = Math.sqrt((x - t.x) ** 2 + (y - t.y) ** 2);
      return dist <= (t.radius || 15);
    });
    if (hit && !tapped.includes(hit.label)) {
      setTapped(p => [...p, hit.label]);
    }
  };

  const handleSubmit = () => {
    const correct = targets.length > 0 && tapped.length >= targets.length;
    onAnswer(correct);
  };

  return (
    <div className="space-y-4">
      <p className="text-center text-sm font-bold text-primary">
        👆 Tap on the correct spot{targets.length > 1 ? 's' : ''} in the picture!
      </p>
      <div className="relative rounded-2xl overflow-hidden border-4 border-primary/30 cursor-crosshair" onClick={handleImageClick}>
        {pageImageUrl ? (
          <img src={pageImageUrl} alt="Activity" className="w-full object-contain max-h-72" />
        ) : (
          <div className="w-full h-56 bg-gradient-to-br from-blue-100 to-purple-100 flex items-center justify-center">
            <p className="text-muted-foreground text-sm">Tap on the picture!</p>
          </div>
        )}
        {tapped.map((label, i) => (
          <div key={i} className="absolute w-8 h-8 bg-secondary rounded-full border-4 border-primary flex items-center justify-center text-xs font-black -translate-x-1/2 -translate-y-1/2 animate-bounce" style={{ left: '50%', top: '50%' }}>
            ✓
          </div>
        ))}
      </div>

      {targets.length > 0 && (
        <div className="flex flex-wrap gap-2 justify-center">
          {targets.map(t => (
            <span key={t.label} className={`px-3 py-1.5 rounded-full text-sm font-bold border-2 ${
              tapped.includes(t.label) ? 'bg-green-100 border-green-400 text-green-700' : 'bg-muted border-border text-muted-foreground'
            }`}>
              {tapped.includes(t.label) ? '✅' : '🎯'} {t.label}
            </span>
          ))}
        </div>
      )}

      <button
        onClick={handleSubmit}
        disabled={targets.length > 0 && tapped.length < targets.length}
        className="w-full py-5 rounded-2xl text-xl font-black text-white shadow-xl disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-transform"
        style={{ background: '#002d72' }}
      >
        ✅ Check My Answer!
      </button>
    </div>
  );
}

// ── Main Quiz Player ─────────────────────────────────────────────────────────
export default function QuizPlayer() {
  const { id, quizIndex } = useParams();
  const navigate = useNavigate();
  const qIdx = parseInt(quizIndex || '0', 10);

  const { data: upload, isLoading } = useQuery({
    queryKey: ['weekly', id],
    queryFn: async () => {
      const items = await api.entities.WeeklyUpload.filter({ id });
      return items[0];
    },
    enabled: !!id,
  });

  const [questionIndex, setQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState(null); // { message, isSuccess }
  const [showConfetti, setShowConfetti] = useState(false);
  const [finished, setFinished] = useState(false);

  const quiz = upload?.generated_quizzes?.[qIdx];
  const questions = quiz?.questions || [];
  const question = questions[questionIndex];
  const pageImageUrl = quiz?.page_image_url || null;

  const handleAnswer = (isCorrect) => {
    if (isCorrect) {
      setScore(s => s + (question.points || 1));
      setShowConfetti(true);
      setTimeout(() => setShowConfetti(false), 1500);
    }
    setFeedback({
      message: isCorrect ? (question.success_feedback || '🌟 Amazing!') : (question.try_again_feedback || '🔄 Try again!'),
      isSuccess: isCorrect,
    });
  };

  const handleNext = () => {
    if (!feedback?.isSuccess) {
      setFeedback(null);
      return;
    }
    setFeedback(null);
    if (questionIndex + 1 >= questions.length) {
      setFinished(true);
    } else {
      setQuestionIndex(i => i + 1);
    }
  };

  if (isLoading || !upload) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #e0f0ff 0%, #fff8e0 100%)' }}>
        <div className="text-center space-y-4">
          <div className="text-6xl animate-bounce">📚</div>
          <p className="text-2xl font-black text-primary">Loading your activity...</p>
        </div>
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #e0f0ff 0%, #fff8e0 100%)' }}>
        <div className="text-center space-y-4">
          <div className="text-6xl">😕</div>
          <p className="text-2xl font-black text-primary">Activity not found!</p>
          <Link to={`/weekly/${id}`}>
            <button className="px-8 py-4 rounded-2xl text-lg font-black text-white" style={{ background: '#002d72' }}>
              ← Go Back
            </button>
          </Link>
        </div>
      </div>
    );
  }

  // ── Finished screen ──
  if (finished) {
    const total = questions.reduce((s, q) => s + (q.points || 1), 0);
    const pct = Math.round((score / total) * 100);
    return (
      <div className="min-h-screen flex items-center justify-center px-4" style={{ background: 'linear-gradient(135deg, #002d72 0%, #004abf 100%)' }}>
        <Confetti active />
        <div className="bg-white rounded-3xl p-10 max-w-sm w-full text-center shadow-2xl space-y-6">
          <div className="text-7xl">{pct >= 80 ? '🏆' : pct >= 50 ? '⭐' : '💪'}</div>
          <h1 className="text-3xl font-black text-primary">Well Done!</h1>
          <div className="py-4 px-6 rounded-2xl bg-secondary/20 border-4 border-secondary">
            <p className="text-5xl font-black text-primary">{score}/{total}</p>
            <p className="text-lg font-bold text-muted-foreground mt-1">points scored</p>
          </div>
          <div className="flex flex-col gap-3">
            {qIdx + 1 < (upload.generated_quizzes?.length || 0) && (
              <button
                onClick={() => navigate(`/play/${id}/${qIdx + 1}`)}
                className="py-4 rounded-2xl text-lg font-black text-foreground shadow-lg active:scale-95 transition-transform"
                style={{ background: '#ffde59' }}
              >
                Next Activity ➡️
              </button>
            )}
            <Link to={`/weekly/${id}`}>
              <button className="w-full py-4 rounded-2xl text-lg font-black text-white active:scale-95 transition-transform" style={{ background: '#002d72' }}>
                ← Back to Activities
              </button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ── Question screen ──
  return (
    <div className="min-h-screen" style={{ background: 'linear-gradient(135deg, #e0f0ff 0%, #fff8e0 100%)' }}>
      <Confetti active={showConfetti} />
      {feedback && <FeedbackBanner message={feedback.message} isSuccess={feedback.isSuccess} onNext={handleNext} />}

      {/* Kid-friendly header */}
      <div className="px-4 pt-6 pb-4" style={{ background: '#002d72' }}>
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <Link to={`/weekly/${id}`}>
            <button className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-white text-xl font-black hover:bg-white/30">
              ←
            </button>
          </Link>
          <div className="text-center">
            <p className="text-white/70 text-xs font-bold uppercase tracking-widest">{quiz.page_reference}</p>
            <p className="text-white font-black text-base leading-tight">{quiz.quiz_title}</p>
          </div>
          <div className="text-right">
            <p className="text-secondary font-black text-xl">{score}</p>
            <p className="text-white/60 text-xs">pts</p>
          </div>
        </div>

        {/* Progress dots */}
        <div className="flex justify-center gap-2 mt-4">
          {questions.map((_, i) => (
            <div key={i} className={`rounded-full transition-all ${
              i < questionIndex ? 'w-6 h-3 bg-secondary' :
              i === questionIndex ? 'w-8 h-3 bg-white' :
              'w-3 h-3 bg-white/30'
            }`} />
          ))}
        </div>
      </div>

      <div className="max-w-xl mx-auto px-4 py-6 space-y-6">
        {/* Question card */}
        <div className="bg-white rounded-3xl shadow-xl overflow-hidden border-4 border-primary/10">
          {/* Audio script banner */}
          {question.audio_script && (
            <div className="px-5 py-4 flex items-start gap-3" style={{ background: '#ffde59' }}>
              <span className="text-2xl">🔊</span>
              <p className="text-base font-bold text-foreground leading-snug">{question.audio_script}</p>
            </div>
          )}

          {/* Page image */}
          {pageImageUrl && (
            <div className="px-5 pt-3">
              <img src={pageImageUrl} alt="Activity" className="w-full rounded-2xl border-2 border-primary/10 object-contain max-h-52" />
            </div>
          )}

          {/* Question text */}
          <div className="px-5 pt-4 pb-2">
            <p className="text-xl font-black text-foreground">{question.question_text}</p>
            <p className="text-xs text-muted-foreground mt-1">{question.question_name} · {question.points || 1} point{(question.points || 1) !== 1 ? 's' : ''}</p>
          </div>

          {/* Interaction */}
          <div className="px-5 pb-6 pt-2">
            {question.question_type === 'categorization' && (
              <CategorizationQuestion key={questionIndex} question={question} onAnswer={handleAnswer} />
            )}
            {question.question_type === 'matching' && (
              <MatchingQuestion key={questionIndex} question={question} onAnswer={handleAnswer} />
            )}
            {question.question_type === 'hot_spot' && (
              <HotSpotQuestion key={questionIndex} question={question} pageImageUrl={pageImageUrl} onAnswer={handleAnswer} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}