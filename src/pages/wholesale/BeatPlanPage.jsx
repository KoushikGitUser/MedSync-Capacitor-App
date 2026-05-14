import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import salesmanService from '@/services/salesman.service';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function BeatPlanPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [beats, setBeats] = useState([]);
  const [salesmen, setSalesmen] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState(new Date().getDay());

  useEffect(() => {
    Promise.all([salesmanService.getAllBeats(), salesmanService.getAllSalesmen()]).then(([b, s]) => {
      setBeats(b || []);
      setSalesmen(s || []);
      setIsLoading(false);
    });
  }, []);

  const today = new Date().getDay();
  const beatsForDay = beats.filter((b) => b.day_of_week === selectedDay);

  // Group by salesman
  const grouped = beatsForDay.reduce((acc, beat) => {
    const key = beat.salesman_id || '__unassigned__';
    if (!acc[key]) acc[key] = { salesmanName: beat.salesman_name || 'Unassigned', beats: [] };
    acc[key].beats.push(beat);
    return acc;
  }, {});

  return (
    <div className="p-4 pb-24">
      <BackButton className="mb-3" />

      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-neutral-text">{t('wholesale.beatPlan')}</h1>
        <button onClick={() => navigate('/wholesale/salesmen')} className="text-sm text-primary font-medium">
          Manage
        </button>
      </div>

      {/* Day selector */}
      <div className="flex gap-1.5 mb-4 overflow-x-auto pb-1">
        {SHORT_DAYS.map((day, idx) => (
          <button
            key={idx}
            onClick={() => setSelectedDay(idx)}
            className={`flex-shrink-0 w-10 h-10 rounded-full text-xs font-medium transition-colors ${
              selectedDay === idx
                ? 'bg-primary text-white'
                : idx === today
                ? 'bg-primary/10 text-primary'
                : 'bg-neutral-100 text-neutral-muted'
            }`}
          >
            {day}
          </button>
        ))}
      </div>

      <h2 className="text-sm font-semibold text-neutral-text mb-3">{DAYS[selectedDay]}</h2>

      {isLoading ? (
        <div className="text-center py-8 text-neutral-muted text-sm">{t('common.loading')}</div>
      ) : Object.keys(grouped).length === 0 ? (
        <div className="text-center py-12 text-neutral-muted">
          <div className="text-4xl mb-3">📅</div>
          <p className="text-sm">No beats scheduled for {DAYS[selectedDay]}</p>
          <button onClick={() => navigate('/wholesale/salesmen')} className="mt-3 btn-primary text-sm">
            Add Beats
          </button>
        </div>
      ) : (
        Object.values(grouped).map(({ salesmanName, beats: dayBeats }) => (
          <div key={salesmanName} className="mb-4">
            <p className="text-xs font-semibold text-neutral-muted mb-2 uppercase tracking-wide">{salesmanName}</p>
            <div className="flex flex-col gap-2">
              {dayBeats.map((beat) => (
                <div key={beat.id} className="card p-3">
                  <p className="text-sm font-medium text-neutral-text">{beat.name}</p>
                  {beat.area && <p className="text-xs text-neutral-muted mt-0.5">{beat.area}</p>}
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
