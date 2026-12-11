package com.ort.app.application.coordinator

import com.ort.app.application.service.AbilityService
import com.ort.app.application.service.CharaService
import com.ort.app.application.service.CommitService
import com.ort.app.application.service.FootstepApplicationService
import com.ort.app.application.service.MessageService
import com.ort.app.application.service.NotificationService
import com.ort.app.application.service.PlayerService
import com.ort.app.application.service.VillageService
import com.ort.app.application.service.VoteApplicationService
import com.ort.app.domain.model.ability.Abilities
import com.ort.app.domain.model.commit.Commits
import com.ort.app.domain.model.daychange.Daychange
import com.ort.app.domain.model.footstep.Footsteps
import com.ort.app.domain.model.player.Players
import com.ort.app.domain.model.village.Village
import com.ort.app.domain.model.village.createDay1Village
import com.ort.app.domain.model.village.toModel
import com.ort.app.domain.model.vote.Votes
import com.ort.app.domain.service.daychange.DaychangeDomainService
import com.ort.dbflute.allcommon.CDef
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.DisplayName
import org.junit.jupiter.api.Test
import org.mockito.ArgumentMatchers.any
import org.mockito.ArgumentMatchers.anyInt
import org.mockito.Mockito.doReturn
import org.mockito.Mockito.mock
import org.mockito.Mockito.mockingDetails
import org.mockito.Mockito.never
import org.mockito.Mockito.verify
import org.mockito.Mockito.verifyNoInteractions
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.SimpleTransactionStatus

/**
 * 同じ村のポーリングが同時に来ても、日付更新を書き込むのは村の行ロックを取れた 1 リクエストだけで、
 * 書き込みはロック後に読み直した最新の村に対して行うことを確認する。
 */
internal class DaychangeCoordinatorConcurrencyTest {
    private val villageService: VillageService = mock(VillageService::class.java)
    private val voteService: VoteApplicationService = mock(VoteApplicationService::class.java)
    private val abilityService: AbilityService = mock(AbilityService::class.java)
    private val commitService: CommitService = mock(CommitService::class.java)
    private val playerService: PlayerService = mock(PlayerService::class.java)
    private val footstepService: FootstepApplicationService = mock(FootstepApplicationService::class.java)

    // 進行中の村なら エピローグ に進め、それ以外 (既に進んだ村) は何もしない日付更新
    private val daychangeDomainService: DaychangeDomainService =
        mock(DaychangeDomainService::class.java) { invocation ->
            val daychange = invocation.arguments.first() as Daychange
            if (invocation.method.name == "changeDayIfNeeded" && daychange.village.status.isProgress()) {
                daychange.copy(village = daychange.village.copy(status = CDef.VillageStatus.エピローグ.toModel()))
            } else {
                daychange
            }
        }
    private val charaService: CharaService = mock(CharaService::class.java)
    private val messageService: MessageService = mock(MessageService::class.java)
    private val notificationService: NotificationService = mock(NotificationService::class.java)
    private val transactionManager: PlatformTransactionManager = mock(PlatformTransactionManager::class.java)

    private val coordinator =
        DaychangeCoordinator(
            villageService,
            voteService,
            abilityService,
            commitService,
            playerService,
            footstepService,
            daychangeDomainService,
            charaService,
            messageService,
            notificationService,
            transactionManager,
        )

    private fun village(status: CDef.VillageStatus): Village = createDay1Village().copy(status = status.toModel())

    @BeforeEach
    fun setUp() {
        doReturn(Votes(emptyList())).`when`(voteService).findVotes(anyInt())
        doReturn(Abilities(emptyList())).`when`(abilityService).findAbilities(anyInt())
        doReturn(Commits(emptyList())).`when`(commitService).findCommits(anyInt())
        doReturn(Players(emptyList())).`when`(playerService).findPlayers(anyInt())
        doReturn(Footsteps(emptyList())).`when`(footstepService).findFootsteps(anyInt())
        doReturn(SimpleTransactionStatus()).`when`(transactionManager).getTransaction(any())
    }

    // Kotlin の非 null 引数には Mockito の any() を渡せないので、呼び出し履歴から確かめる
    private fun invocationsOf(
        mock: Any,
        methodName: String,
    ) = mockingDetails(mock).invocations.filter { it.method.name == methodName }

    private fun assertNoDaychangeWritten() {
        assertTrue(invocationsOf(villageService, "updateDaychangeDifference").isEmpty())
        assertTrue(invocationsOf(notificationService, "notifyDaychange").isEmpty())
    }

    @Test
    @DisplayName("日付更新が要らないポーリングは、ロックもトランザクションも取らない")
    fun noDaychangeTakesNoLock() {
        coordinator.changeDayIfNeeded(village(CDef.VillageStatus.エピローグ))

        verify(villageService, never()).tryLock(anyInt())
        verifyNoInteractions(transactionManager)
    }

    @Test
    @DisplayName("別のリクエストが日付更新中でロックを取れなければ、待たずに何も書かずに戻る")
    fun lockedByAnotherRequestSkips() {
        val progress = village(CDef.VillageStatus.進行中)
        doReturn(false).`when`(villageService).tryLock(progress.id)

        coordinator.changeDayIfNeeded(progress)

        verify(villageService).tryLock(progress.id)
        assertTrue(invocationsOf(villageService, "findVillage").isEmpty())
        assertNoDaychangeWritten()
    }

    @Test
    @DisplayName("ロックを取れたら村を読み直し、読み直した村に対して日付更新を書き込む")
    fun lockedUpdatesWithReloadedVillage() {
        val stale = village(CDef.VillageStatus.進行中)
        val latest = stale.copy(name = "reloaded")
        doReturn(true).`when`(villageService).tryLock(stale.id)
        doReturn(latest).`when`(villageService).findVillage(stale.id, false)

        coordinator.changeDayIfNeeded(stale)

        verify(villageService).findVillage(stale.id, false)
        verify(villageService).updateDaychangeDifference(
            latest,
            latest.copy(status = CDef.VillageStatus.エピローグ.toModel()),
        )
    }

    @Test
    @DisplayName("読み直した村が既に別のリクエストで日付更新済みなら、何も書かない")
    fun alreadyUpdatedByAnotherRequestWritesNothing() {
        val stale = village(CDef.VillageStatus.進行中)
        doReturn(true).`when`(villageService).tryLock(stale.id)
        doReturn(stale.copy(status = CDef.VillageStatus.エピローグ.toModel()))
            .`when`(villageService)
            .findVillage(stale.id, false)

        coordinator.changeDayIfNeeded(stale)

        assertNoDaychangeWritten()
    }
}
