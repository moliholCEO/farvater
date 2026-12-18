import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import buoy from '../../assets/buoy-transparent.png';

const steps = [
  ['Измерение', 'Датчики собирают показания воды и воздуха в точке установки станции.'],
  ['Обработка', 'Показания одного сеанса связываются с устройством, датчиками и временем замера.'],
  ['Передача', 'Сервер принимает сеанс через HTTP API в формате JSON.'],
  ['Хранение', 'В базе сохраняются время сеанса и отдельные показания датчиков.'],
  ['Отображение', 'Сайт запрашивает данные и выводит текущие показания, графики и журнал.'],
];

// Заполняется подтверждёнными этапами с ISO-датами. Изображения и подробности необязательны.
const milestones = [];
const team = [
  { name: 'Касимов Максим Фалерьевич', role: 'Программист', school: 'Ученик 10 «Ф» класса школы № 1517.' },
  { name: 'Фимин Макар Андреевич', role: 'Схемотехник', school: 'Ученик 10 «Ф» класса школы № 1517.' },
  { name: 'Черномырдин Владимир Сергеевич', role: 'Конструктор', school: 'Ученик 10 «Ю» класса школы № 1517.' },
];
const milestoneDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeZone: 'UTC' });

function DevelopmentTimeline() {
  if (!milestones.length) return <p className="project-empty">Записи о ходе разработки ещё не опубликованы.</p>;
  return <ol className="project-timeline">
    {[...milestones].sort((a, b) => b.date.localeCompare(a.date)).map(entry => <li key={entry.id}>
      <time dateTime={entry.date}>{milestoneDate.format(new Date(entry.date))}</time>
      <div>
        <h3>{entry.title}</h3><p>{entry.summary}</p>
        {entry.details?.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        {entry.image && <figure><img src={entry.image.src} alt={entry.image.alt}
          width={entry.image.width} height={entry.image.height} loading="lazy" /></figure>}
      </div>
    </li>)}
  </ol>;
}

export function AboutStation({ overview }) {
  return <div className="project-sections">
    <section className="project-section" aria-labelledby="about-title" data-overview-reveal="aboutProcess">
      <h2 id="about-title">Как работает станция</h2>
      <ol className="project-flow">
        {steps.map(([title, detail], index) => <li key={title}>
          <span className="project-step" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <h3>{title}</h3><p>{detail}</p>
        </li>)}
      </ol>
    </section>
    <section className="project-section project-construction" aria-labelledby="construction-title" data-overview-reveal="aboutDesign">
      <div>
        <h2 id="construction-title">Конструкция буя</h2>
        <p>Верхний корпус находится над водой. Нижняя рама и боковые крепления видны на исходном изображении станции.</p>
        <p>Датчики измеряют параметры среды рядом с буем. Подробные чертежи и 3D-модель пока не опубликованы.</p>
      </div>
      <figure><img src={buoy} width="1280" height="720" loading="lazy"
        alt="Буй «Фарватер» с верхним корпусом, нижней рамой и боковыми креплениями" />
        <figcaption>Общий вид буя</figcaption></figure>
    </section>
    <section className="project-section" aria-labelledby="technology-title" data-overview-reveal="aboutTech">
      <h2 id="technology-title">Технологии проекта</h2>
      <dl className="project-technology">
        <div><dt>Станция</dt><dd>Плавучая конструкция и датчики воды и воздуха. На сайте сейчас доступен демонстрационный архив.</dd></div>
        <div><dt>Приём и хранение</dt><dd>Flask принимает данные через REST API, SQLAlchemy связывает сеансы и показания в SQLite.</dd></div>
        <div><dt>Веб-интерфейс</dt><dd>React и Vite отвечают за интерфейс. SVG-график строится по измерениям из API.</dd></div>
      </dl>
    </section>
    <section className="project-section" aria-labelledby="development-title" data-overview-reveal="aboutProgress">
      <h2 id="development-title">Ход разработки</h2>
      <DevelopmentTimeline />
    </section>
    <section className="project-section project-team" aria-labelledby="team-title">
      <h2 id="team-title" data-overview-reveal="aboutTeam">Команда проекта</h2>
      <ul className="project-team-list" role="list">
        {team.map(({ name, role, school }, index) => <li className="project-team-member" key={name}
          data-overview-reveal={'aboutMember' + index}>
          <h3>{name}</h3><p className="project-team-role">{role}</p><p className="project-team-school">{school}</p>
        </li>)}
      </ul>
      <Link className="button ghost text-link" to={overview + '#pokazaniya'}>Посмотреть показания <ArrowUpRight size={16} /></Link>
    </section>
  </div>;
}
