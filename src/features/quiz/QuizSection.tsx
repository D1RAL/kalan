import { useState } from 'react';
import type { TaskState } from '../../app/state';
import { QuizIcon, RefreshIcon } from '../../components/icons';
import { Button, Panel, Pill } from '../../components/ui';
import { plural, t } from '../../i18n';
import type { QueuedJob, StudyMaterial } from '../../lib/storage/types';
import { runMaterialTask } from '../study-material/generation';
import { GenerationMetaLine, TaskStatus } from '../study-material/TaskStatus';
import { QuizPlayer } from './QuizPlayer';

interface QuizSectionProps {
  material: StudyMaterial;
  state: TaskState | undefined;
  job: QueuedJob | undefined;
}

/** Multiple-choice quiz: generated like the other tasks (Smart Router), then played locally. */
export function QuizSection({ material, state, job }: QuizSectionProps) {
  const [playing, setPlaying] = useState(false);
  const quiz = material.quiz;
  const running = state?.status === 'running';
  const count = quiz?.data.questions.length ?? 0;
  const generate = () => void runMaterialTask(material.id, 'quiz');

  return (
    <Panel aria-labelledby="quiz-heading">
      <header className="border-line flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
        <h2 id="quiz-heading" className="flex items-center gap-2 font-semibold">
          <QuizIcon className="text-brand" /> {t('task.quiz')}
          {count > 0 && (
            <span className="text-muted text-sm font-normal">
              {plural(count, 'quiz.count.one', 'quiz.count')}
            </span>
          )}
        </h2>
        {quiz && !playing && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="primary" onClick={() => setPlaying(true)}>
              {t('quiz.start')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<RefreshIcon />}
              disabled={running}
              onClick={generate}
            >
              {t('task.regenerate')}
            </Button>
          </div>
        )}
      </header>
      <div className="space-y-4 p-5">
        <TaskStatus materialId={material.id} task="quiz" state={state} job={job} />
        {quiz ? (
          playing ? (
            <QuizPlayer
              key={quiz.meta.generatedAt}
              materialId={material.id}
              questions={quiz.data.questions}
              best={quiz.best}
              onClose={() => setPlaying(false)}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-muted text-sm">{t('quiz.ready')}</p>
                {quiz.best && (
                  <Pill tone="brand">
                    {t('quiz.best', { correct: quiz.best.correct, total: quiz.best.total })}
                  </Pill>
                )}
              </div>
              <GenerationMetaLine meta={quiz.meta} />
            </>
          )
        ) : (
          !running &&
          !job &&
          !state && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-muted max-w-md text-sm">{t('quiz.empty')}</p>
              <Button size="sm" variant="primary" icon={<QuizIcon />} onClick={generate}>
                {t('quiz.create')}
              </Button>
            </div>
          )
        )}
      </div>
    </Panel>
  );
}
