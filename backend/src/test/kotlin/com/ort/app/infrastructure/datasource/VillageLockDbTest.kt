package com.ort.app.infrastructure.datasource

import com.ort.app.domain.model.village.VillageRepository
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.TransactionDefinition
import org.springframework.transaction.support.TransactionTemplate
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * 実 DB で、村の行ロックが日付更新の同時実行を 1 本に絞れることを確認する (DB が必要: docker-compose の mysql)。
 * 村が 1 件も無い DB ではスキップする。
 */
@SpringBootTest
class VillageLockDbTest {
    @Autowired
    private lateinit var villageRepository: VillageRepository

    @Autowired
    private lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    private lateinit var transactionManager: PlatformTransactionManager

    private fun newTransaction() =
        TransactionTemplate(transactionManager).apply {
            propagationBehavior = TransactionDefinition.PROPAGATION_REQUIRES_NEW
        }

    @Test
    fun second_request_does_not_wait_while_another_holds_the_lock() {
        val villageId = jdbcTemplate.queryForObject("SELECT MIN(VILLAGE_ID) FROM VILLAGE", Int::class.java)
        assumeTrue(villageId != null, "村が無い DB ではスキップ")
        villageId!!

        val locked = CountDownLatch(1)
        val release = CountDownLatch(1)
        val executor = Executors.newSingleThreadExecutor()
        try {
            // 日付更新中のリクエスト: ロックを取って保持する
            val holder =
                executor.submit<Boolean> {
                    newTransaction().execute {
                        val acquired = villageRepository.tryLock(villageId)
                        locked.countDown()
                        release.await(30, TimeUnit.SECONDS)
                        acquired
                    }
                }
            assertTrue(locked.await(30, TimeUnit.SECONDS))

            // 同時に来たリクエスト: 待たずに取れないと分かる
            val startedAt = System.nanoTime()
            val second = newTransaction().execute { villageRepository.tryLock(villageId) }!!
            val elapsedMillis = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - startedAt)
            assertFalse(second)
            assertTrue(elapsedMillis < 1000, "ロック待ちをしていないこと (${elapsedMillis}ms)")

            release.countDown()
            assertTrue(holder.get(30, TimeUnit.SECONDS))

            // 先のリクエストが終われば取れる
            assertTrue(newTransaction().execute { villageRepository.tryLock(villageId) }!!)
        } finally {
            release.countDown()
            executor.shutdownNow()
        }
    }
}
