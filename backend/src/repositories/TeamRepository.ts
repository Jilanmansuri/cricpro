import BaseRepository from './BaseRepository';
import { Team } from '../models/Team';
import { ITeam } from '../types';
import { ClientSession } from 'mongoose';

export class TeamRepository extends BaseRepository<ITeam> {
  constructor() {
    super(Team);
  }

  private buildOwnerOrMasterFilter(baseFilter: any, userId?: any): any {
    if (!userId) return baseFilter;
    return {
      ...baseFilter,
      $or: [
        { createdBy: userId },
        { createdBy: null },
        { createdBy: { $exists: false } },
      ],
    };
  }

  private escapeRegex(val: string): string {
    return val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  async findByName(name: string, session?: ClientSession, userId?: any): Promise<ITeam | null> {
    if (!name || !name.trim()) return null;
    const escaped = this.escapeRegex(name.trim());
    const nameOr = [
      { name: { $regex: new RegExp(`^${escaped}$`, 'i') } },
      { officialName: { $regex: new RegExp(`^${escaped}$`, 'i') } },
      { displayName: { $regex: new RegExp(`^${escaped}$`, 'i') } },
      { shortName: { $regex: new RegExp(`^${escaped}$`, 'i') } },
    ];
    if (userId) {
      const userOwned = await this.model.findOne({ $or: nameOr, createdBy: userId }).session(session || null).exec();
      if (userOwned) return userOwned;
    }
    return await this.model.findOne(this.buildOwnerOrMasterFilter({ $or: nameOr }, userId)).session(session || null).exec();
  }

  async findByTeamId(teamId: string, session?: ClientSession, userId?: any): Promise<ITeam | null> {
    if (!teamId || !teamId.trim()) return null;
    const escaped = this.escapeRegex(teamId.trim());
    const base = { teamId: { $regex: new RegExp(`^${escaped}$`, 'i') } };
    if (userId) {
      const userOwned = await this.model.findOne({ ...base, createdBy: userId }).session(session || null).exec();
      if (userOwned) return userOwned;
    }
    return await this.model.findOne(this.buildOwnerOrMasterFilter(base, userId)).session(session || null).exec();
  }

  async findByAbbreviation(abbr: string, session?: ClientSession, userId?: any): Promise<ITeam | null> {
    if (!abbr || !abbr.trim()) return null;
    const escaped = this.escapeRegex(abbr.trim());
    const base = { abbreviation: { $regex: new RegExp(`^${escaped}$`, 'i') } };
    if (userId) {
      const userOwned = await this.model.findOne({ ...base, createdBy: userId }).session(session || null).exec();
      if (userOwned) return userOwned;
    }
    return await this.model.findOne(this.buildOwnerOrMasterFilter(base, userId)).session(session || null).exec();
  }

  async findByAlias(alias: string, session?: ClientSession, userId?: any): Promise<ITeam | null> {
    if (!alias || !alias.trim()) return null;
    const clean = alias.trim().toLowerCase();
    const base = { aliases: clean };
    if (userId) {
      const userOwned = await this.model.findOne({ ...base, createdBy: userId }).session(session || null).exec();
      if (userOwned) return userOwned;
    }
    return await this.model.findOne(this.buildOwnerOrMasterFilter(base, userId)).session(session || null).exec();
  }

  async upsertMasterTeam(teamData: Partial<ITeam>, session?: ClientSession): Promise<ITeam> {
    const identifier = teamData.teamId || teamData.abbreviation;
    let existing: ITeam | null = null;

    if (identifier) {
      existing = await this.findByTeamId(identifier, session);
    }

    if (!existing && (teamData.officialName || teamData.name)) {
      const nameToSearch = (teamData.officialName || teamData.name)!;
      existing = await this.findByName(nameToSearch, session);
    }

    if (existing) {
      Object.assign(existing, teamData);
      if (teamData.aliases && Array.isArray(teamData.aliases)) {
        const mergedAliases = Array.from(new Set([...(existing.aliases || []), ...teamData.aliases.map(a => a.toLowerCase().trim())]));
        existing.aliases = mergedAliases;
      }
      return await existing.save({ session });
    }

    return await this.create(teamData, session);
  }

  async findAllMaster(filters: any = {}, session?: ClientSession): Promise<ITeam[]> {
    return await this.model.find(filters).session(session || null).exec();
  }
}

export default TeamRepository;
