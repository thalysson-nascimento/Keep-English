export interface RankingUser {
  id: string;
  name: string;
  avatar: string;
  xp: number;
  stars: number;
  perfectTests: number;
}

export interface RankingRepository {
  findUsers(): Promise<RankingUser[]>;
  findRewardsCreatedSince(
    date: Date,
  ): Promise<{ userId: string; xp: number; stars: number; createdAt: Date }[]>;
}
