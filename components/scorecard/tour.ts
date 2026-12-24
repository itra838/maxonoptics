import type { ToolTourConfig } from '@/components/suite/ToolTour'

export const TOUR: ToolTourConfig = {
  key: 'maxon.weatherScorecard.tour.v1',
  steps: [
    { anchor: 'site', title: 'Set your observing spot', body: 'Forecasts are wrong in local ways: a valley, a coast, a city. The tool keeps a separate record for each spot. If you use Sky Explorer, your place is already filled in.' },
    { anchor: 'tonight', title: 'Tonight, with your record applied', body: 'This is the cloud forecast for the dark hours. Once your record shows a clear lean, a corrected figure appears beside it.' },
    { anchor: 'night', title: 'Pick the night', body: 'Last night is chosen for you. Any night of the past two months works, because the tool looks up what the forecast said the day before.', try: { hint: 'Try it: change the start or end time.' } },
    { anchor: 'forecast', title: 'What was promised', body: 'The cloud figure fills itself in. If you planned with another forecast, choose it and type its number. Each forecast gets its own record.' },
    { anchor: 'seen', title: 'What you got', body: 'Only the cloud answer is needed. Choose what fits most of the night. Score the nights you stayed in too, since one look out of the window counts.', try: { hint: 'Try it: choose how cloudy it was.' } },
    { anchor: 'lost', title: 'What cost you time', body: 'Lower the hours if the night ended early, then tick what cut it short. When the same thing keeps happening, the tool suggests a way to fix it, free ones first.' },
    { anchor: 'score', title: 'The night’s score', body: 'A score of 100 means the forecast was right. Saving adds the night to your record. It stays in this browser, and nothing is sent anywhere.' },
    { anchor: 'record', title: 'Which way it leans', body: 'Each row is one night. The bar is what you saw and the line is what was forecast. After five nights the tool can say whether the forecast runs gloomy or hopeful.' },
    { anchor: 'swing', title: 'How often it changes its mind', body: 'Two months of forecasts for your spot, made one, two and three days ahead. It shows how early a plan is worth making.' },
    { anchor: 'copy', title: 'Keep a copy', body: 'Clearing your browser clears the record, so save a copy now and then. You can load it on another device, or open the table version in a spreadsheet.' },
  ],
}
