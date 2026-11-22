import React from 'react';
import { CalendarGrid } from './styles.js';

interface CalendarCell {
  key: string;
  dayOfMonth: string;
  isCurrentMonth: boolean;
}

const pad = (value: number): string => String(value).padStart(2, '0');

const formatKey = (date: Date): string =>
  `${String(date.getFullYear()).padStart(4, '0')}-${pad(
    date.getMonth() + 1
  )}-${pad(date.getDate())}`;

const getWeekdayLabels = (): string[] => {
  // 2024-01-07 is a Sunday, so the labels start at the week start.
  const formatter = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
  const labels: string[] = [];
  for (let index = 0; index < 7; index++) {
    labels.push(formatter.format(new Date(2024, 0, 7 + index)));
  }
  return labels;
};

const getCalendarCells = (today: Date = new Date()): CalendarCell[] => {
  const totalCells = 42;
  const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const current = new Date(
    today.getFullYear(),
    today.getMonth(),
    1 - firstDayOfMonth.getDay()
  );
  const cells: CalendarCell[] = [];

  for (let index = 0; index < totalCells; index++) {
    cells.push({
      key: formatKey(current),
      dayOfMonth: String(current.getDate()),
      isCurrentMonth: current.getMonth() === today.getMonth(),
    });
    current.setDate(current.getDate() + 1);
  }

  return cells;
};

const Calendar = () => {
  const daysOfWeek = getWeekdayLabels();
  const calendarCells = getCalendarCells();

  return (
    <CalendarGrid>
      {daysOfWeek.map((day) => (
        <div key={day} className="header-cell">{day}</div>
      ))}
      {calendarCells.map((cell) => (
        <div
          key={cell.key}
          className={cell.isCurrentMonth ? 'day-cell' : 'day-cell prev-month'}
        >
          {cell.dayOfMonth}
        </div>
      ))}
    </CalendarGrid>
  );
};

export default Calendar;
