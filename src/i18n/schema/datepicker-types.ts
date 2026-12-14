export interface MilestoneTranslation {
  name: string
  shortName: string
  impact: string
}

export interface DatepickerTranslations {
  months: string[]
  weekdays: string[]
  bc: string
  ad: string
  century: string
  decade: string
  year: string
  historicalEvents: string
  calendarTitle: string
  chronometerTitle: string
  todayShort: string
  spaceMilestones: string
  milestones: Record<string, MilestoneTranslation>
  stepUnits: {
    day: string
    month: string
    year: string
  }
  openCalendarTooltip: string
  chronometerDateAria: string
  selectSimDateAria: string
  calendarDialogAria: string
  closeCalendarAria: string
  returnToActiveMonthAria: string
  returnToActiveDateTitle: string
  snapToToday: string
  julianDayAbbrev: string
  prevDay: string
  nextDay: string
  prevMonth: string
  nextMonth: string
  selectMonth: string
  prevYear: string
  nextYear: string
  prevDecade: string
  nextDecade: string
  prev10Years: string
  next10Years: string
  observationYear: string
  yearInputTooltip: string
  historicalMilestonesAria: string
  stepBackwardYear: string
  stepBackwardMonth: string
  stepForwardMonth: string
  stepForwardYear: string
  scrubTooltips: {
    minus100y: string
    minus10y: string
    minus1y: string
    minus1d: string
    plus1d: string
    plus1y: string
    plus10y: string
    plus100y: string
  }
  prevMonthDay: string
  nextMonthDay: string
  realTimeToday: string
  yearSelectorAria: string
  prevRangeAria: string
  nextRangeAria: string
  closeYearModalAria: string
  zoomOutToCenturies: string
  zoomOutToDecades: string
  centuryFormat: string
}
