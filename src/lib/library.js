// The workouts and weekly plans the app offers.
// Strength items are: [exercise name, sets, reps, starting weight in kg (0 = bodyweight)].
// Try changing a number here and see it change in the app.

export const LIB = {
  fbA: { name: 'Full body A', type: 'strength', min: 50, items: [['Back squat', 3, 5, 60], ['Bench press', 3, 5, 50], ['Barbell row', 3, 8, 45], ['Plank', 3, '45s', 0]] },
  fbB: { name: 'Full body B', type: 'strength', min: 50, items: [['Deadlift', 3, 5, 80], ['Overhead press', 3, 5, 35], ['Pull-up', 3, 6, 0], ['Walking lunge', 3, 10, 16]] },
  fbC: { name: 'Full body C', type: 'strength', min: 45, items: [['Front squat', 3, 6, 45], ['Incline dumbbell press', 3, 10, 18], ['Romanian deadlift', 3, 8, 60], ['Farmer carry', 3, '40m', 24]] },
  easy: { name: 'Easy run', type: 'cardio', min: 30, target: '30 min at a pace you could chat at (zone 2).' },
  int: { name: 'Interval run', type: 'cardio', min: 40, target: '10 min warm-up, 6 × 400 m hard with 90 s easy jog between, 10 min cool-down.' },
  long: { name: 'Long run', type: 'cardio', min: 55, target: '45–60 min easy. Finish feeling like you could do more.' },
  mob: { name: 'Mobility flow', type: 'mobility', min: 20, items: [['Cat-cow', 1, 10, 0], ['World’s greatest stretch', 2, '5/side', 0], ['90/90 hip switches', 2, '60s', 0], ['Thoracic rotations', 2, '8/side', 0]] },
};

// Each week starts on Monday. null = rest day.
export const PLANS = {
  hybrid: { name: 'Hybrid starter', desc: '3 strength days, 2 runs and a mobility day.', week: ['fbA', 'easy', 'fbB', 'mob', 'fbC', 'long', null] },
  strength: { name: 'Strength 3-day', desc: 'Full-body lifting Mon, Wed, Fri with a mobility day.', week: ['fbA', null, 'fbB', null, 'fbC', 'mob', null] },
  run: { name: '5K builder', desc: 'Four runs a week building toward a strong 5 km.', week: ['easy', 'mob', 'int', null, 'easy', 'long', null] },
};

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
