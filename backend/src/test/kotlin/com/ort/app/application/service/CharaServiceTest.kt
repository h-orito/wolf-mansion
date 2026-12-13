package com.ort.app.application.service

import com.ort.app.domain.model.chara.Chara
import com.ort.app.domain.model.chara.CharaImage
import com.ort.app.domain.model.chara.CharaImages
import com.ort.app.domain.model.chara.CharaRepository
import com.ort.app.domain.model.chara.CharaSize
import com.ort.app.domain.model.chara.FaceType
import org.junit.jupiter.api.DisplayName
import org.junit.jupiter.api.Test
import org.mockito.Mockito.inOrder
import org.mockito.Mockito.mock

class CharaServiceTest {
    private fun image(
        code: String,
        name: String,
        isDisplay: Boolean = true,
    ) = CharaImage(faceType = FaceType(code = code, name = name), url = "u$code", isDisplay = isDisplay)

    private val chara =
        Chara(
            id = 1,
            name = "キャラ",
            shortName = "キ",
            defaultJoinMessage = null,
            defaultFirstdayMessage = null,
            size = CharaSize(60, 60),
            images = CharaImages(listOf(image("10", "通常"), image("11", "笑顔"), image("12", "泣き", false))),
        )

    @Test
    @DisplayName("表情差分は指定された順に 1 から並び順を振り直す")
    fun reordersBySpecifiedOrder() {
        val repository = mock(CharaRepository::class.java)
        CharaService(repository).modifyOriginalCharaImages(
            chara,
            listOf(
                CharaService.OriginalCharaImageModification("12", "泣き", true),
                CharaService.OriginalCharaImageModification("10", "ふつう", true),
                CharaService.OriginalCharaImageModification("11", "笑顔", false),
            ),
        )
        val order = inOrder(repository)
        order.verify(repository).updateOriginalCharaImage(12, "泣き", true, 1)
        order.verify(repository).updateOriginalCharaImage(10, "ふつう", true, 2)
        order.verify(repository).updateOriginalCharaImage(11, "笑顔", false, 3)
    }

    @Test
    @DisplayName("指定に含まれない表情差分は既存の順で後ろに続け、名前と表示はそのまま")
    fun keepsUnlistedImagesAfterListed() {
        val repository = mock(CharaRepository::class.java)
        CharaService(repository).modifyOriginalCharaImages(
            chara,
            listOf(CharaService.OriginalCharaImageModification("11", "笑顔", true)),
        )
        val order = inOrder(repository)
        order.verify(repository).updateOriginalCharaImage(11, "笑顔", true, 1)
        order.verify(repository).updateOriginalCharaImage(10, "通常", true, 2)
        order.verify(repository).updateOriginalCharaImage(12, "泣き", false, 3)
    }
}
