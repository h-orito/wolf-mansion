package com.ort.app.application.coordinator

import com.ort.app.application.service.*
import com.ort.app.domain.model.daychange.Daychange
import com.ort.app.domain.model.village.Village
import com.ort.app.domain.service.daychange.DaychangeDomainService
import org.springframework.stereotype.Service
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate

@Service
class DaychangeCoordinator(
    private val villageService: VillageService,
    private val voteService: VoteApplicationService,
    private val abilityService: AbilityService,
    private val commitService: CommitService,
    private val playerService: PlayerService,
    private val footstepService: FootstepApplicationService,
    private val daychangeDomainService: DaychangeDomainService,
    private val charaService: CharaService,
    private val messageService: MessageService,
    private val notificationService: NotificationService,
    transactionManager: PlatformTransactionManager,
) {
    private val transactionTemplate = TransactionTemplate(transactionManager)

    /**
     * 村ポーリングから呼ばれ、更新時刻を過ぎていれば日付を進める。トランザクションの外から呼ぶこと。
     *
     * 同じ村のポーリングは同時に何本も来るため、日付更新を書き込むのは村の行ロックを取れた 1 リクエストだけにする。
     * ロックを取れなかったリクエストは待たずに戻る（日付更新は数秒かかり、待たせると接続とスレッドを占有するため）。
     */
    fun changeDayIfNeeded(village: Village) {
        // 終了・廃村の村は日付が進まないため、ポーリングのたびに投票・能力などを読まない
        if (village.status.isFinished()) return
        // ほとんどのポーリングでは何も変わらないので、まずロックを取らずに判定だけする
        if (!process(village, persist = false)) return
        transactionTemplate.executeWithoutResult {
            if (!villageService.tryLock(village.id)) return@executeWithoutResult
            // ロックを取る前に読んだ村は、別のリクエストが既に日付を進めた後の古い状態かもしれないので読み直す。
            // ロックがトランザクション最初の読み取りなので、ここからの読み取りはロックを取った時点以降の状態になる
            val latest = villageService.findVillage(village.id, excludeGone = false) ?: return@executeWithoutResult
            if (latest.status.isFinished()) return@executeWithoutResult
            process(latest, persist = true)
        }
    }

    /**
     * 日付更新の判定と処理を行い、何か変化があったかを返す。persist が false なら書き込まない。
     */
    private fun process(
        village: Village,
        persist: Boolean,
    ): Boolean {
        val votes = voteService.findVotes(village.id)
        val abilities = abilityService.findAbilities(village.id)
        val commits = commitService.findCommits(village.id)
        val players = playerService.findPlayers(village.id)
        val footsteps = footstepService.findFootsteps(village.id)
        // キャラチップは日付更新が決まったときにしか使わないので、その時点まで読まない
        // （ポーリングのたびに通るため、毎回読むと DB 負荷が大きい）
        val charasProvider = {
            village.setting.chara.let { charaService.findCharachips(it.charachipIds, it.isOriginalCharachip).charas() }
        }

        var changed = false
        val updateIfNeeded = { current: Daychange, next: Daychange ->
            if (!next.isSame(current)) {
                changed = true
                if (persist) update(current, next)
            }
        }

        var daychange = Daychange(village, abilities, votes, footsteps, players)
        daychange =
            daychangeDomainService.leaveParticipantIfNeeded(daychange).let {
                updateIfNeeded(daychange, it)
                it.copy(
                    village =
                        it.village.copy(
                            participants = it.village.participants.filterNotGone(),
                            spectators = it.village.spectators.filterNotGone(),
                        ),
                )
            }
        if (changed && !persist) return true
        daychange =
            daychangeDomainService.cancelOrExtendPrologueIfNeeded(daychange).let {
                updateIfNeeded(daychange, it)
                it
            }
        if (changed && !persist) return true
        if (daychange.village.status.isCanceled()) return changed
        daychangeDomainService.changeDayIfNeeded(daychange, commits, charasProvider).also {
            updateIfNeeded(daychange, it)
            if (persist) notifyIfNeeded(daychange, it)
        }
        return changed
    }

    private fun update(
        current: Daychange,
        changed: Daychange,
    ) {
        villageService.updateDaychangeDifference(current.village, changed.village)
        voteService.updateDaychangeDifference(changed.village.id, current.votes, changed.votes)
        abilityService.updateDaychangeDifference(changed.village, current.abilities, changed.abilities)
        playerService.updateDaychangeDifference(current.players, changed.players)
        footstepService.updateDaychangeDifference(changed.village, current.footsteps, changed.footsteps)
        messageService.updateDaychangeDifference(changed.village, current.messages, changed.messages)
        notificationService.notifyDaychange(changed.village.id, changed.tweets)
    }

    private fun notifyIfNeeded(
        current: Daychange,
        changed: Daychange,
    ) {
        if (current.village.status.isPrologue() && changed.village.status.isProgress()) {
            notificationService.notifyVillageStartToCustomerIfNeeded(changed.village)
        } else if (current.village.status.isProgress() && changed.village.status.isEpilogue()) {
            notificationService.notifyVillageEpilogueToCustomerIfNeeded(changed.village)
        } else if (
            !current.village.status.isEpilogue() &&
            current.village.days.latestDay() != changed.village.days.latestDay()
        ) {
            notificationService.notifyVillageDaychangeToCustomerIfNeeded(changed.village)
        }
    }
}
