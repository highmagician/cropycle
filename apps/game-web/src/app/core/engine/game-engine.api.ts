import { InjectionToken } from '@angular/core';
import {
  CraftPayload,
  GameSaveState,
  NpcId,
  SceneId,
  SeasonEndResolvePayload,
  TradeOfferItem,
  TradePayload,
} from '../models/game-save.models';

/**
 * Pure command-based async engine contract.
 * Implementations can evaluate synchronously in the browser (LocalGameEngineService)
 * or remotely via REST / Firestore (RemoteGameEngineService) without changing any
 * UI components or reactive state store code.
 */
export interface GameEngineApi {
  loadState(saveId: string): Promise<GameSaveState>;
  resetProgress(saveId: string): Promise<GameSaveState>;
  plantCrop(state: GameSaveState, plotId: string, seedId: string): Promise<GameSaveState>;
  digFarmPlot(state: GameSaveState): Promise<GameSaveState>;
  cancelPlotAction(state: GameSaveState, plotId: string): Promise<GameSaveState>;
  harvestPlot(state: GameSaveState, plotId: string): Promise<GameSaveState>;
  craftItem(state: GameSaveState, payload: CraftPayload): Promise<GameSaveState>;
  executeTrade(state: GameSaveState, payload: TradePayload): Promise<GameSaveState>;
  endWeek(state: GameSaveState): Promise<GameSaveState>;
  forageWildHerb(state: GameSaveState): Promise<GameSaveState>;
  switchScene(state: GameSaveState, scene: SceneId): Promise<GameSaveState>;
  completeQuestChainStep(state: GameSaveState, chainId: string): Promise<GameSaveState>;
  completeShortQuest(
    state: GameSaveState,
    npcId: NpcId,
    questId?: string,
  ): Promise<GameSaveState>;
  claimSeasonalMission(
    state: GameSaveState,
    offer?: TradeOfferItem[],
  ): Promise<GameSaveState>;
  dismissSeasonIntro(state: GameSaveState): Promise<GameSaveState>;
  resolveSeasonEnd(
    state: GameSaveState,
    payload: SeasonEndResolvePayload,
  ): Promise<GameSaveState>;
  importSaveState(state: GameSaveState): Promise<GameSaveState>;
  skipTutorial(state: GameSaveState): Promise<GameSaveState>;
  completeTutorial(state: GameSaveState): Promise<GameSaveState>;
  restartTutorial(state: GameSaveState): Promise<GameSaveState>;
}

export const GAME_ENGINE_API = new InjectionToken<GameEngineApi>('GAME_ENGINE_API');
