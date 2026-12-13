package com.ort.app.application.service

import com.ort.app.domain.model.chara.Chara
import com.ort.app.domain.model.chara.CharaRepository
import com.ort.app.domain.model.chara.Charachip
import com.ort.app.domain.model.chara.Charachips
import com.ort.app.domain.model.chara.Charas
import org.springframework.stereotype.Service
import org.springframework.web.multipart.MultipartFile

@Service
class CharaService(
    private val charaRepository: CharaRepository,
) {
    fun findCharachips(): Charachips = charaRepository.findCharachips()

    fun findCharachips(
        ids: List<Int>,
        isOriginal: Boolean,
    ): Charachips = charaRepository.findCharachips(ids, isOriginal)

    fun findCharachip(
        charachipId: Int,
        isOriginal: Boolean,
    ): Charachip? = charaRepository.findCharachip(charachipId, isOriginal)

    fun findCharas(
        charachipId: Int,
        isOriginal: Boolean,
    ): Charas = charaRepository.findCharas(charachipId, isOriginal)

    fun findCharasByCharachipId(
        idList: List<Int>,
        isOriginal: Boolean,
    ): Charas = charaRepository.findCharasByCharaIdList(idList, isOriginal)

    fun findChara(
        charaId: Int,
        isOriginal: Boolean,
    ): Chara? = charaRepository.findChara(charaId, isOriginal)

    fun registerOriginalCharachip(name: String): Charachip = charaRepository.registerOriginalCharachip(name)

    fun registerOriginalChara(
        charachipId: Int,
        charaName: String,
        charaShortName: String,
        charaImageFile: MultipartFile,
    ): Chara = charaRepository.registerOriginalChara(charachipId, charaName, charaShortName, "通常", charaImageFile)

    fun registerOriginalCharaImage(
        charachipId: Int,
        charaId: Int,
        faceTypeName: String,
        charaImageFile: MultipartFile,
    ) {
        charaRepository.registerOriginalCharaImage(charachipId, charaId, faceTypeName, charaImageFile)
    }

    /**
     * 表情差分の名前・表示有無・並び順を更新する。並び順は [modifications] の順で、
     * 含まれない画像は既存の順のまま後ろに続ける。
     */
    fun modifyOriginalCharaImages(
        chara: Chara,
        modifications: List<OriginalCharaImageModification>,
    ) {
        val byCode = modifications.associateBy { it.faceTypeCode }
        val unlisted =
            chara.images.list
                .filter { it.faceType.code !in byCode }
                .map { OriginalCharaImageModification(it.faceType.code, it.faceType.name, it.isDisplay) }
        (modifications + unlisted).forEachIndexed { index, item ->
            charaRepository.updateOriginalCharaImage(
                item.faceTypeCode.toInt(),
                item.faceTypeName,
                item.isDisplay,
                index + 1,
            )
        }
    }

    data class OriginalCharaImageModification(
        val faceTypeCode: String,
        val faceTypeName: String,
        val isDisplay: Boolean,
    )
}
