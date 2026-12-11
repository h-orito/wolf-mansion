package com.ort.app.domain.service

import com.ort.app.domain.model.chara.Chara
import com.ort.app.domain.model.chara.CharaImages
import com.ort.app.domain.model.chara.CharaSize
import com.ort.app.domain.model.chara.Charachip
import com.ort.app.domain.model.chara.Charachips
import com.ort.app.domain.model.chara.Charas
import com.ort.app.domain.model.player.Authority
import com.ort.app.domain.model.player.Player
import com.ort.app.domain.model.skill.Skill
import com.ort.app.domain.model.village.createDay1Village
import com.ort.app.domain.model.village.createPrologueVillage
import com.ort.app.domain.model.village.createVillageParticipant
import com.ort.app.domain.model.village.participant.VillageParticipants
import com.ort.dbflute.allcommon.CDef
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

internal class ParticipateDomainServiceTest {
    private val service = ParticipateDomainService()

    @Test
    fun `入村できる未参加者には選択可能なキャラチップとキャラを返す`() {
        val situation = service.convertToSituation(createPrologueVillage(), null, createPlayer(), charachips())

        assertTrue(situation.isAvailableParticipate)
        assertEquals(listOf(1), situation.selectableCharachipList.map { it.id })
        assertEquals(listOf(101, 102), situation.selectableCharaList.map { it.id })
    }

    @Test
    fun `入村済みのキャラは選択可能なキャラから除く`() {
        val joined = createVillageParticipant(skill = Skill(CDef.Skill.村人), id = 101)
        val village =
            createPrologueVillage().copy(participants = VillageParticipants(count = 1, list = listOf(joined)))

        val situation = service.convertToSituation(village, null, createPlayer(), charachips())

        assertEquals(listOf(102), situation.selectableCharaList.map { it.id })
    }

    @Test
    fun `参加済みならキャラ一覧を返さない`() {
        val myself = createVillageParticipant(skill = Skill(CDef.Skill.村人), id = 101)
        val village =
            createPrologueVillage().copy(participants = VillageParticipants(count = 1, list = listOf(myself)))

        val situation = service.convertToSituation(village, myself, createPlayer(), charachips())

        assertTrue(situation.selectableCharachipList.isEmpty())
        assertTrue(situation.selectableCharaList.isEmpty())
    }

    @Test
    fun `プロローグ以外では未参加でもキャラ一覧を返さない`() {
        val situation = service.convertToSituation(createDay1Village(), null, createPlayer(), charachips())

        assertFalse(situation.isAvailableParticipate)
        assertFalse(situation.isAvailableSpectate)
        assertTrue(situation.selectableCharachipList.isEmpty())
        assertTrue(situation.selectableCharaList.isEmpty())
    }

    private fun createPlayer(): Player =
        Player(
            id = 999,
            name = "player",
            twitterUserName = null,
            introduction = null,
            authority = Authority(CDef.Authority.プレイヤー.code(), CDef.Authority.プレイヤー.alias()),
            isRestrictedParticipation = false,
            shouldCheckAccessInfo = false,
        )

    private fun charachips(): Charachips =
        Charachips(
            list =
                listOf(
                    Charachip(
                        id = 1,
                        name = "chip",
                        designer = null,
                        descriptionUrl = null,
                        isAvailableChangeName = false,
                        charas = Charas(list = listOf(chara(101), chara(102))),
                    ),
                ),
        )

    private fun chara(id: Int): Chara =
        Chara(
            id = id,
            name = "name$id",
            shortName = "s",
            defaultJoinMessage = null,
            defaultFirstdayMessage = null,
            size = CharaSize(width = 50, height = 77),
            images = CharaImages(list = emptyList()),
        )
}
