import { Activity, Team, User, Workout } from '../models/index.js';

function badRequest(message: string) {
  return Object.assign(new Error(message), { status: 400 });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isObjectIdString(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{24}$/i.test(value);
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!isRecord(input)) throw badRequest('Activity must be an object');
  const { userId, teamId, type, minutes } = input;
  if (!isObjectIdString(userId)) throw badRequest('A valid userId is required');
  if (!isObjectIdString(teamId)) throw badRequest('A valid teamId is required');
  if (typeof type !== 'string' || !type.trim()) throw badRequest('Activity type is required');
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 1) {
    throw badRequest('Activity minutes must be a positive number');
  }

  const [user, team] = await Promise.all([User.findById(userId), Team.findById(teamId)]);
  if (!user) throw Object.assign(new Error('User not found'), { status: 404 });
  if (!team) throw Object.assign(new Error('Team not found'), { status: 404 });

  return Activity.create({
    user: user._id,
    team: team._id,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!isRecord(input)) throw badRequest('Team must be an object');
  const { name, mascot, members } = input;
  if (typeof name !== 'string' || !name.trim()) throw badRequest('Team name is required');
  if (typeof mascot !== 'string' || !mascot.trim()) throw badRequest('Team mascot is required');
  if (members !== undefined && !Array.isArray(members)) throw badRequest('Team members must be an array');

  const memberIds: unknown[] = members === undefined ? [] : members;
  const validMemberIds = memberIds.filter(isObjectIdString);
  if (validMemberIds.length !== memberIds.length) throw badRequest('Team members must be valid user IDs');
  const normalizedMemberIds = [...new Set(validMemberIds.map((id) => id.toLowerCase()))];
  if (normalizedMemberIds.length > 0) {
    const existingUsers = await User.find({ _id: { $in: normalizedMemberIds } }).select('_id').lean();
    if (existingUsers.length !== normalizedMemberIds.length) {
      throw Object.assign(new Error('One or more team members were not found'), { status: 404 });
    }
  }

  return Team.create({
    name: name.trim(),
    mascot: mascot.trim(),
    members: normalizedMemberIds,
  });
}

export async function getLeaderboard() {
  const teams = await Team.aggregate<{ teamName: string; totalPoints: number }>([
    {
      $lookup: {
        from: Activity.collection.name,
        localField: '_id',
        foreignField: 'team',
        as: 'activities',
      },
    },
    { $set: { totalPoints: { $sum: '$activities.points' } } },
    { $sort: { totalPoints: -1, name: 1 } },
    { $project: { _id: 0, teamName: '$name', totalPoints: 1 } },
  ]);
  return teams.map((team, index) => ({ ...team, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const normalizedEmail = userEmail.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).lean();
  if (!user) throw Object.assign(new Error('User not found'), { status: 404 });

  const [recentActivity, workouts] = await Promise.all([
    Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean(),
    Workout.find().sort({ title: 1 }).lean(),
  ]);
  const activityFocus = recentActivity
    ? ({ run: 'endurance', cycle: 'endurance', walk: 'endurance', strength: 'strength' }[recentActivity.type.toLowerCase()]
      ?? recentActivity.type.toLowerCase())
    : undefined;
  const goalFocus = user.fitnessGoal.trim().toLowerCase();
  const hasGoalWorkout = workouts.some((workout) => workout.focus.toLowerCase() === goalFocus);
  const preferredFocus = hasGoalWorkout ? goalFocus : activityFocus ?? goalFocus;
  const matchingWorkouts = workouts.filter((workout) => workout.focus.toLowerCase() === preferredFocus);
  const orderedWorkouts = [
    ...matchingWorkouts,
    ...workouts.filter((workout) => workout.focus.toLowerCase() !== preferredFocus),
  ];

  return orderedWorkouts.map((workout, index) => {
    const reason = index === 0 && hasGoalWorkout
      ? `Recommended for your ${user.fitnessGoal} goal${recentActivity ? ` and recent ${recentActivity.type} activity` : ''}.`
      : index === 0 && recentActivity
        ? `Recommended based on your recent ${recentActivity.type} activity.`
        : `Another option to support your ${user.fitnessGoal} goal.`;
    return { ...workout, reason };
  });
}

export { User };
