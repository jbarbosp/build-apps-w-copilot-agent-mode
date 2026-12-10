import { Activity, Team, User, Workout } from '../models/index.js';

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('Activity details are required'), { status: 400 });
  }

  const { userId, teamId, type, minutes, occurredAt: inputOccurredAt } = input as Record<string, unknown>;
  if (
    typeof userId !== 'string' ||
    !/^[a-f\d]{24}$/i.test(userId) ||
    typeof teamId !== 'string' ||
    !/^[a-f\d]{24}$/i.test(teamId) ||
    typeof type !== 'string' ||
    !type.trim() ||
    typeof minutes !== 'number' ||
    !Number.isFinite(minutes) ||
    minutes <= 0
  ) {
    throw Object.assign(new Error('Valid user, team, type, and positive minutes are required'), { status: 400 });
  }

  const [user, team] = await Promise.all([User.exists({ _id: userId }), Team.exists({ _id: teamId })]);
  if (!user || !team) {
    throw Object.assign(new Error('Activity user or team was not found'), { status: 400 });
  }

  let occurredAt = new Date();
  if (inputOccurredAt !== undefined) {
    if (typeof inputOccurredAt !== 'string' && typeof inputOccurredAt !== 'number') {
      throw Object.assign(new Error('Activity date must be a valid date'), { status: 400 });
    }
    occurredAt = new Date(inputOccurredAt);
    if (Number.isNaN(occurredAt.getTime())) {
      throw Object.assign(new Error('Activity date must be a valid date'), { status: 400 });
    }
  }

  return Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt,
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('Team details are required'), { status: 400 });
  }

  const { name, mascot, members: inputMembers } = input as Record<string, unknown>;
  if (typeof name !== 'string' || !name.trim() || typeof mascot !== 'string' || !mascot.trim()) {
    throw Object.assign(new Error('Team name and mascot are required'), { status: 400 });
  }

  const members = inputMembers === undefined ? [] : inputMembers;
  if (
    !Array.isArray(members) ||
    members.some((member) => typeof member !== 'string' || !/^[a-f\d]{24}$/i.test(member))
  ) {
    throw Object.assign(new Error('Team members must be valid user IDs'), { status: 400 });
  }

  const uniqueMemberCount = new Set(members).size;
  if (uniqueMemberCount > 0 && (await User.countDocuments({ _id: { $in: members } })) !== uniqueMemberCount) {
    throw Object.assign(new Error('One or more team members were not found'), { status: 400 });
  }

  return Team.create({ name: name.trim(), mascot: mascot.trim(), members });
}

export async function getLeaderboard() {
  const teams = await Activity.aggregate<{ teamName: string; totalPoints: number }>([
    { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
    { $sort: { totalPoints: -1, _id: 1 } },
    {
      $lookup: {
        from: Team.collection.name,
        localField: '_id',
        foreignField: '_id',
        as: 'team',
      },
    },
    { $unwind: '$team' },
    { $project: { _id: 0, teamName: '$team.name', totalPoints: 1 } },
  ]);

  return teams.map((team, index) => ({ ...team, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) {
    throw Object.assign(new Error('User was not found'), { status: 404 });
  }

  const [recentActivity, workouts] = await Promise.all([
    Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean(),
    Workout.find().lean(),
  ]);
  const activityType = recentActivity?.type.toLowerCase();
  const activityFocus = activityType && ['run', 'cycle', 'walk'].includes(activityType)
    ? 'endurance'
    : activityType;
  const preferredFocuses = [activityFocus, user.fitnessGoal.toLowerCase()].filter(
    (focus, index, focuses): focus is string => Boolean(focus) && focuses.indexOf(focus) === index,
  );
  const recommendedWorkout = [...workouts].sort((first, second) => {
    const firstPreference = preferredFocuses.indexOf(first.focus.toLowerCase());
    const secondPreference = preferredFocuses.indexOf(second.focus.toLowerCase());
    return (firstPreference < 0 ? preferredFocuses.length : firstPreference)
      - (secondPreference < 0 ? preferredFocuses.length : secondPreference);
  })[0];

  if (!recommendedWorkout) return [];

  const matchedActivity = activityFocus === recommendedWorkout.focus.toLowerCase();
  const reason = matchedActivity
    ? `Recommended based on your recent ${recentActivity?.type} activity.`
    : `Recommended to support your ${user.fitnessGoal} fitness goal.`;
  return [{ ...recommendedWorkout, reason }];
}

export { User };
