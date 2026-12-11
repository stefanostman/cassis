-- MySQL dump 10.13  Distrib 8.0.27, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: cassis
-- ------------------------------------------------------
-- Server version	8.0.27

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `base_case`
--

DROP TABLE IF EXISTS `base_case`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `base_case` (
  `objectId` char(36) NOT NULL,
  `diaryNumber` varchar(20) NOT NULL,
  `classification` varchar(8) NOT NULL,
  `caseSentence` varchar(100) NOT NULL,
  `classification_ValueList` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT 'classification',
  `extraclass_ValueList` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT 'extraClass',
  PRIMARY KEY (`objectId`),
  CONSTRAINT `base_case_ibfk_1` FOREIGN KEY (`objectId`) REFERENCES `cassis_objects` (`objectId`) ON DELETE CASCADE,
  CONSTRAINT `chk_case_classification_list` CHECK ((cast(`classification_ValueList` as char charset binary) = cast(_utf8mb4'classification' as char charset binary))),
  CONSTRAINT `chk_case_extraclass_list` CHECK ((cast(`extraclass_ValueList` as char charset binary) = cast(_utf8mb4'extraClass' as char charset binary)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `base_case`
--

LOCK TABLES `base_case` WRITE;
/*!40000 ALTER TABLE `base_case` DISABLE KEYS */;
INSERT INTO `base_case` VALUES ('2bdc92eb-576b-428a-a0a0-4746e2e4a14a','2.3.4-2026-000002','2.3.4','testärende 2','classification','extraClass'),('a5d64641-a010-4f49-ad4c-3324e37634eb','1.2.3-2026-000001','fråga','ett första ärende','classification','extraClass');
/*!40000 ALTER TABLE `base_case` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `base_document`
--

DROP TABLE IF EXISTS `base_document`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `base_document` (
  `objectId` char(36) NOT NULL,
  `recordId` char(36) NOT NULL,
  `name` varchar(100) NOT NULL,
  `documentType` varchar(100) NOT NULL,
  `documentType_ValueList` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT 'documentType',
  `filetype` varchar(4) NOT NULL,
  `filesize` int unsigned NOT NULL,
  `filename` varchar(41) NOT NULL,
  `originalFilename` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL,
  PRIMARY KEY (`objectId`),
  KEY `recordId` (`recordId`),
  CONSTRAINT `base_document_ibfk_1` FOREIGN KEY (`objectId`) REFERENCES `cassis_objects` (`objectId`) ON DELETE CASCADE,
  CONSTRAINT `base_document_ibfk_2` FOREIGN KEY (`recordId`) REFERENCES `base_record` (`objectId`) ON DELETE RESTRICT,
  CONSTRAINT `chk_document_type_list` CHECK ((cast(`documentType_ValueList` as char charset binary) = cast(_utf8mb4'documentType' as char charset binary)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `base_document`
--

LOCK TABLES `base_document` WRITE;
/*!40000 ALTER TABLE `base_document` DISABLE KEYS */;
INSERT INTO `base_document` VALUES ('6f051767-e229-4b08-bc87-463955f8e76d','b62527e5-3d0e-48bc-b200-4c554f99981c','Tjänsteanteckningar','Tjänsteanteckning','documentType','docx',15870,'6f051767-e229-4b08-bc87-463955f8e76d.docx','Budget 2026-2027.docx'),('82ba7b2e-e15a-467b-9bf7-32d57cf6ce7a','b62527e5-3d0e-48bc-b200-4c554f99981c','kundens beställning','Beställning','documentType','pdf',1886314,'82ba7b2e-e15a-467b-9bf7-32d57cf6ce7a.pdf','Cellbetong.pdf');
/*!40000 ALTER TABLE `base_document` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `base_record`
--

DROP TABLE IF EXISTS `base_record`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `base_record` (
  `objectId` char(36) NOT NULL,
  `name` varchar(50) NOT NULL,
  `description` varchar(100) NOT NULL,
  `recordType` varchar(100) NOT NULL,
  `recordType_ValueList` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT 'recordType',
  PRIMARY KEY (`objectId`),
  CONSTRAINT `base_record_ibfk_1` FOREIGN KEY (`objectId`) REFERENCES `cassis_objects` (`objectId`) ON DELETE CASCADE,
  CONSTRAINT `chk_record_type_list` CHECK ((cast(`recordType_ValueList` as char charset binary) = cast(_utf8mb4'recordType' as char charset binary)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `base_record`
--

LOCK TABLES `base_record` WRITE;
/*!40000 ALTER TABLE `base_record` DISABLE KEYS */;
INSERT INTO `base_record` VALUES ('661cf242-95f0-4a66-b080-5924e554dbdd','initial handling','beställning','BESTÄLLNING','recordType'),('a2c4ad3e-3145-4d95-9c97-8772900578d0','en andra handling','handling 2','Komplettering','recordType'),('b62527e5-3d0e-48bc-b200-4c554f99981c','Initial fråga','Inkommande fråga från motbart','Fråga_Svar','recordType');
/*!40000 ALTER TABLE `base_record` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `case_conversation_posts`
--

DROP TABLE IF EXISTS `case_conversation_posts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `case_conversation_posts` (
  `id` char(36) NOT NULL,
  `caseId` char(36) NOT NULL,
  `authorId` char(36) DEFAULT NULL,
  `authorName` varchar(50) NOT NULL,
  `body` text CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
  `created` datetime(3) NOT NULL,
  `updated` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `caseId` (`caseId`,`created`,`id`),
  KEY `authorId` (`authorId`),
  CONSTRAINT `case_conversation_posts_ibfk_1` FOREIGN KEY (`caseId`) REFERENCES `base_case` (`objectId`) ON DELETE CASCADE,
  CONSTRAINT `case_conversation_posts_ibfk_2` FOREIGN KEY (`authorId`) REFERENCES `cassis_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `case_conversation_posts`
--

LOCK TABLES `case_conversation_posts` WRITE;
/*!40000 ALTER TABLE `case_conversation_posts` DISABLE KEYS */;
INSERT INTO `case_conversation_posts` VALUES ('8ed5d056-7209-496d-b659-161e292bf065','a5d64641-a010-4f49-ad4c-3324e37634eb','7573f284-a3c2-4b23-899e-4221c558072c','h1','Jag är gärna med','2026-11-15 23:58:05.998','2026-11-15 23:58:05.998'),('acaa8ce7-587b-403d-853b-a9bb4b46bbc9','a5d64641-a010-4f49-ad4c-3324e37634eb','47657532-a347-4c78-accd-b78772fe830c','k1','Jag är vald koordinator. Jagar nu personer till arbetsgruppen för detta ärende','2026-11-15 23:57:21.854','2026-11-15 23:57:21.854'),('cde9da45-85d2-4a5d-8042-19f4ecdfe51b','a5d64641-a010-4f49-ad4c-3324e37634eb','16f5d10c-b57d-4b41-a985-7d549386e40c','cassis_admin','Tänk på detta för det här ärendet','2026-11-15 23:55:48.666','2026-11-15 23:55:48.666');
/*!40000 ALTER TABLE `case_conversation_posts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `case_extraclass`
--

DROP TABLE IF EXISTS `case_extraclass`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `case_extraclass` (
  `caseId` char(36) NOT NULL,
  `position` int NOT NULL,
  `value` varchar(50) NOT NULL,
  `value_ValueList` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT 'extraClass',
  PRIMARY KEY (`caseId`,`position`),
  CONSTRAINT `case_extraclass_ibfk_1` FOREIGN KEY (`caseId`) REFERENCES `base_case` (`objectId`) ON DELETE CASCADE,
  CONSTRAINT `chk_extra_value_list` CHECK ((cast(`value_ValueList` as char charset binary) = cast(_utf8mb4'extraClass' as char charset binary)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `case_extraclass`
--

LOCK TABLES `case_extraclass` WRITE;
/*!40000 ALTER TABLE `case_extraclass` DISABLE KEYS */;
INSERT INTO `case_extraclass` VALUES ('2bdc92eb-576b-428a-a0a0-4746e2e4a14a',0,'extraklass 1','extraClass'),('2bdc92eb-576b-428a-a0a0-4746e2e4a14a',1,'extraklass2','extraClass'),('a5d64641-a010-4f49-ad4c-3324e37634eb',0,'fråga_1','extraClass'),('a5d64641-a010-4f49-ad4c-3324e37634eb',1,'Fråga 2','extraClass');
/*!40000 ALTER TABLE `case_extraclass` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cassis_objects`
--

DROP TABLE IF EXISTS `cassis_objects`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cassis_objects` (
  `objectId` char(36) NOT NULL,
  `objectType` varchar(50) NOT NULL,
  `created` datetime(3) NOT NULL,
  `createdBy` varchar(50) NOT NULL,
  `lastUpdated` datetime(3) NOT NULL,
  `lastUpdatedBy` varchar(50) NOT NULL,
  PRIMARY KEY (`objectId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cassis_objects`
--

LOCK TABLES `cassis_objects` WRITE;
/*!40000 ALTER TABLE `cassis_objects` DISABLE KEYS */;
INSERT INTO `cassis_objects` VALUES ('11f604c5-761c-4751-b2b8-10051e182f57','cassis_valuelistelement','2026-11-15 17:14:34.768','cassis_admin','2026-11-15 17:14:34.768','cassis_admin'),('1deb66b0-c72e-4dbd-ad5f-53a3f180817f','cassis_valuelist','2026-11-15 17:34:10.634','system','2026-11-15 18:12:13.301','cassis_admin'),('1e663979-3731-46b2-b1cb-8ddd66d9554b','cassis_valuelistelement','2026-11-15 17:58:06.502','cassis_admin','2026-11-15 17:58:06.502','cassis_admin'),('2446ed2d-1d08-4ff0-a362-76cebcfc1f51','cassis_valuelistelement','2026-11-15 18:13:03.875','cassis_admin','2026-11-15 18:13:03.875','cassis_admin'),('2bdc92eb-576b-428a-a0a0-4746e2e4a14a','base_case','2026-11-14 23:17:16.599','cassis_admin','2026-11-14 23:17:16.599','cassis_admin'),('36e777e0-a004-4ec9-ab76-1eff05bc017b','cassis_valuelistelement','2026-11-15 07:30:13.328','system','2026-11-15 07:30:13.328','system'),('44515335-16dc-4e96-8a8e-2227b734ff37','cassis_valuelistelement','2026-11-15 17:14:42.517','cassis_admin','2026-11-15 17:14:42.517','cassis_admin'),('47b5401a-0ff1-475e-919b-6f06aafb850d','cassis_valuelistelement','2026-11-15 07:30:13.330','system','2026-11-15 07:30:13.330','system'),('4c599d00-e6ea-448d-abb7-c61b8f3dcbad','cassis_valuelist','2026-11-15 07:30:13.316','system','2026-11-15 07:30:13.316','system'),('57adad53-8273-4167-82a4-cfb1bca3a392','cassis_valuelistelement','2026-11-15 07:30:13.324','system','2026-11-15 07:30:13.324','system'),('5d13b08a-4cad-4d40-bff9-a2f24f5982f1','cassis_valuelistelement','2026-11-15 07:30:13.333','system','2026-11-15 07:30:13.333','system'),('657a3d26-554a-4cb4-963c-9ab930f32d9f','cassis_valuelistelement','2026-11-15 17:15:13.505','cassis_admin','2026-11-15 17:15:13.505','cassis_admin'),('661cf242-95f0-4a66-b080-5924e554dbdd','base_record','2026-11-14 23:17:50.376','cassis_admin','2026-11-14 23:17:50.376','cassis_admin'),('692fe0eb-8ae3-4d1c-9ad5-ef888a6b88c6','cassis_valuelistelement','2026-11-15 17:58:12.285','cassis_admin','2026-11-15 17:58:12.285','cassis_admin'),('6f051767-e229-4b08-bc87-463955f8e76d','base_document','2026-11-15 18:52:33.353','cassis_admin','2026-11-15 18:52:33.353','cassis_admin'),('71bc5fb6-604b-4c73-9f64-f9189bba34d8','cassis_valuelist','2026-11-15 07:30:13.308','system','2026-11-15 07:30:13.308','system'),('722f22c3-05fa-4598-bae6-2c0098c3576b','cassis_valuelistelement','2026-11-15 17:57:58.430','cassis_admin','2026-11-15 17:57:58.430','cassis_admin'),('7930c5fe-ccb7-4deb-be01-ea35831ea229','cassis_valuelistelement','2026-11-15 09:15:41.409','cassis_admin','2026-11-15 09:15:41.409','cassis_admin'),('82ba7b2e-e15a-467b-9bf7-32d57cf6ce7a','base_document','2026-11-15 18:16:00.218','cassis_admin','2026-11-15 18:16:00.218','cassis_admin'),('85238271-abff-4f71-9dcf-20181694d46b','cassis_valuelistelement','2026-11-15 18:12:53.485','cassis_admin','2026-11-15 18:12:53.485','cassis_admin'),('8676544e-8c96-4f1d-b009-4df4d34a5381','cassis_valuelistelement','2026-11-15 07:30:13.326','system','2026-11-15 07:30:13.326','system'),('a2c4ad3e-3145-4d95-9c97-8772900578d0','base_record','2026-11-14 21:26:35.921','cassis_admin','2026-11-14 21:26:35.921','cassis_admin'),('a5d64641-a010-4f49-ad4c-3324e37634eb','base_case','2026-11-14 20:26:33.183','cassis_admin','2026-11-14 20:26:33.183','cassis_admin'),('ac8c8581-938c-45f1-9e89-229623531c09','cassis_valuelist','2026-11-15 07:30:13.313','system','2026-11-15 07:30:13.313','system'),('afa2f6d4-47d3-43d0-8320-7cdff912cffa','cassis_valuelist','2026-11-15 17:14:12.235','cassis_admin','2026-11-15 17:14:12.235','cassis_admin'),('b62527e5-3d0e-48bc-b200-4c554f99981c','base_record','2026-11-14 20:27:43.750','cassis_admin','2026-11-14 20:27:43.750','cassis_admin'),('bcd940bf-8f84-4da8-b649-9301f220094d','cassis_valuelistelement','2026-11-15 07:30:13.318','system','2026-11-15 07:30:13.318','system'),('bd7f4280-a790-4e7c-9449-6a783bf2f338','cassis_valuelistelement','2026-11-15 07:30:13.331','system','2026-11-15 07:30:13.331','system'),('ccf7b242-4caf-4ac7-a283-d0c3fe26bc37','cassis_valuelistelement','2026-11-15 07:30:13.322','system','2026-11-15 07:30:13.322','system'),('cdbdcb78-7fe3-4a70-828e-f01a35c45d2d','cassis_valuelistelement','2026-11-15 07:30:13.327','system','2026-11-15 07:30:13.327','system'),('d3b8eb7d-6d68-42ce-b46b-cd8f078f2443','cassis_valuelistelement','2026-11-15 09:16:48.120','cassis_admin','2026-11-15 09:16:48.120','cassis_admin'),('e1673c02-8ca3-496b-859d-28517ceb42c0','cassis_valuelistelement','2026-11-15 17:58:23.360','cassis_admin','2026-11-15 17:58:23.360','cassis_admin'),('e65196d7-252b-4c4f-a6b4-c2b2c4bf4c99','cassis_valuelistelement','2026-11-15 18:12:47.180','cassis_admin','2026-11-15 18:12:47.180','cassis_admin'),('f7660f7a-f357-455f-b4fa-1c6d31bf80b2','cassis_valuelistelement','2026-11-15 07:30:13.334','system','2026-11-15 07:30:13.334','system'),('f7fabace-940a-4930-a45b-b77a3b5dc99a','cassis_valuelist','2026-11-15 07:30:13.314','system','2026-11-15 09:15:54.957','cassis_admin');
/*!40000 ALTER TABLE `cassis_objects` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cassis_relations`
--

DROP TABLE IF EXISTS `cassis_relations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cassis_relations` (
  `id` char(36) NOT NULL,
  `sourceId` char(36) NOT NULL,
  `targetId` char(36) NOT NULL,
  `relationType` varchar(100) NOT NULL DEFAULT '',
  `objectTypes` varchar(101) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sourceId` (`sourceId`,`targetId`,`relationType`),
  KEY `targetId` (`targetId`),
  CONSTRAINT `cassis_relations_ibfk_1` FOREIGN KEY (`sourceId`) REFERENCES `cassis_objects` (`objectId`) ON DELETE CASCADE,
  CONSTRAINT `cassis_relations_ibfk_2` FOREIGN KEY (`targetId`) REFERENCES `cassis_objects` (`objectId`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cassis_relations`
--

LOCK TABLES `cassis_relations` WRITE;
/*!40000 ALTER TABLE `cassis_relations` DISABLE KEYS */;
INSERT INTO `cassis_relations` VALUES ('661cf242-95f0-4a66-b080-5924e554dbdd','2bdc92eb-576b-428a-a0a0-4746e2e4a14a','661cf242-95f0-4a66-b080-5924e554dbdd','parent-child','base_case-base_record'),('a2c4ad3e-3145-4d95-9c97-8772900578d0','a5d64641-a010-4f49-ad4c-3324e37634eb','a2c4ad3e-3145-4d95-9c97-8772900578d0','parent-child','base_case-base_record'),('b62527e5-3d0e-48bc-b200-4c554f99981c','a5d64641-a010-4f49-ad4c-3324e37634eb','b62527e5-3d0e-48bc-b200-4c554f99981c','parent-child','base_case-base_record'),('bafbab6b-7e50-4191-9dea-d4107298366c','2bdc92eb-576b-428a-a0a0-4746e2e4a14a','b62527e5-3d0e-48bc-b200-4c554f99981c','','base_case-base_record');
/*!40000 ALTER TABLE `cassis_relations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cassis_sessions`
--

DROP TABLE IF EXISTS `cassis_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cassis_sessions` (
  `token_hash` char(64) NOT NULL,
  `user_id` char(36) NOT NULL,
  `expires_at` datetime NOT NULL,
  PRIMARY KEY (`token_hash`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `cassis_sessions_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `cassis_users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cassis_sessions`
--

LOCK TABLES `cassis_sessions` WRITE;
/*!40000 ALTER TABLE `cassis_sessions` DISABLE KEYS */;
INSERT INTO `cassis_sessions` VALUES ('7fa64f33d3e074273e4cd52239f4966794efe26634a9265901c93ca95393cfbb','16f5d10c-b57d-4b41-a985-7d549386e40c','2026-11-15 04:25:14'),('a166a3dee429f3682b91536953ddb5747fde4147607d4f5f06693fd5d7b37761','47657532-a347-4c78-accd-b78772fe830c','2026-11-16 07:58:21'),('aaa0c01c2babf60d29c893fd34e35a0d22ba2b6adf166ea8394afef6328648c7','16f5d10c-b57d-4b41-a985-7d549386e40c','2026-11-15 05:08:20'),('ba8d8b646c0d4f5c1bdf58b6dc44a443ed69d8dbf04057e47c44fbadabe19625','16f5d10c-b57d-4b41-a985-7d549386e40c','2026-11-15 15:40:11');
/*!40000 ALTER TABLE `cassis_sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cassis_user_roles`
--

DROP TABLE IF EXISTS `cassis_user_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cassis_user_roles` (
  `userId` char(36) NOT NULL,
  `roleId` char(36) NOT NULL,
  PRIMARY KEY (`userId`,`roleId`),
  KEY `roleId` (`roleId`),
  CONSTRAINT `cassis_user_roles_ibfk_1` FOREIGN KEY (`userId`) REFERENCES `cassis_users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `cassis_user_roles_ibfk_2` FOREIGN KEY (`roleId`) REFERENCES `cassis_valuelistelements` (`objectId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cassis_user_roles`
--

LOCK TABLES `cassis_user_roles` WRITE;
/*!40000 ALTER TABLE `cassis_user_roles` DISABLE KEYS */;
INSERT INTO `cassis_user_roles` VALUES ('16f5d10c-b57d-4b41-a985-7d549386e40c','47b5401a-0ff1-475e-919b-6f06aafb850d'),('7573f284-a3c2-4b23-899e-4221c558072c','5d13b08a-4cad-4d40-bff9-a2f24f5982f1'),('47657532-a347-4c78-accd-b78772fe830c','bd7f4280-a790-4e7c-9449-6a783bf2f338');
/*!40000 ALTER TABLE `cassis_user_roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cassis_users`
--

DROP TABLE IF EXISTS `cassis_users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cassis_users` (
  `id` char(36) NOT NULL,
  `username` varchar(50) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cassis_users`
--

LOCK TABLES `cassis_users` WRITE;
/*!40000 ALTER TABLE `cassis_users` DISABLE KEYS */;
INSERT INTO `cassis_users` VALUES ('16f5d10c-b57d-4b41-a985-7d549386e40c','cassis_admin','7172cf33b8df4321752e3c04a5f64b0d:80fbfdebffb8c3738d22c36b164a80f4af1488965f6cf7a8b1b2eb11621ae2a9dde397770686853bb9567c373d6e11def1d64cd79260cc282091c159a5d16dc2'),('47657532-a347-4c78-accd-b78772fe830c','k1','bfd339e1b1620564a64233599d0c8c00:202b6a0c43e1e5505c2c3e3b1d2e3fd3b23c75b5a95a6cfdd4dc83d33d4ce2a052d370658242035de216e022156bd2628a16f9ab9f4fd1ef50f18f60dfda9ab7'),('7573f284-a3c2-4b23-899e-4221c558072c','h1','7861320a75462f30a6c12783188a1c43:67945cbdfd6fd37f926791337572001a709770e9ec7a2d9d66437a3bdd1ae64256011254775bf154538b45cf1994c24af004338e8101c723a7c38700b4457202');
/*!40000 ALTER TABLE `cassis_users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cassis_valuelistelements`
--

DROP TABLE IF EXISTS `cassis_valuelistelements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cassis_valuelistelements` (
  `objectId` char(36) NOT NULL,
  `listId` char(36) NOT NULL,
  `value` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  PRIMARY KEY (`objectId`),
  UNIQUE KEY `listId` (`listId`,`value`),
  CONSTRAINT `cassis_valuelistelements_ibfk_1` FOREIGN KEY (`objectId`) REFERENCES `cassis_objects` (`objectId`) ON DELETE CASCADE,
  CONSTRAINT `cassis_valuelistelements_ibfk_2` FOREIGN KEY (`listId`) REFERENCES `cassis_valuelists` (`objectId`),
  CONSTRAINT `cassis_valuelistelements_chk_1` CHECK ((char_length(`value`) > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cassis_valuelistelements`
--

LOCK TABLES `cassis_valuelistelements` WRITE;
/*!40000 ALTER TABLE `cassis_valuelistelements` DISABLE KEYS */;
INSERT INTO `cassis_valuelistelements` VALUES ('85238271-abff-4f71-9dcf-20181694d46b','1deb66b0-c72e-4dbd-ad5f-53a3f180817f','Beslut'),('e65196d7-252b-4c4f-a6b4-c2b2c4bf4c99','1deb66b0-c72e-4dbd-ad5f-53a3f180817f','Beställning'),('2446ed2d-1d08-4ff0-a362-76cebcfc1f51','1deb66b0-c72e-4dbd-ad5f-53a3f180817f','Tjänsteanteckning'),('f7660f7a-f357-455f-b4fa-1c6d31bf80b2','4c599d00-e6ea-448d-abb7-c61b8f3dcbad','Beslutsfattare'),('5d13b08a-4cad-4d40-bff9-a2f24f5982f1','4c599d00-e6ea-448d-abb7-c61b8f3dcbad','Handläggare'),('bd7f4280-a790-4e7c-9449-6a783bf2f338','4c599d00-e6ea-448d-abb7-c61b8f3dcbad','Koordinator'),('d3b8eb7d-6d68-42ce-b46b-cd8f078f2443','4c599d00-e6ea-448d-abb7-c61b8f3dcbad','Testare'),('47b5401a-0ff1-475e-919b-6f06aafb850d','4c599d00-e6ea-448d-abb7-c61b8f3dcbad','admin'),('bcd940bf-8f84-4da8-b649-9301f220094d','71bc5fb6-604b-4c73-9f64-f9189bba34d8','1.2.3'),('ccf7b242-4caf-4ac7-a283-d0c3fe26bc37','71bc5fb6-604b-4c73-9f64-f9189bba34d8','2.3.4'),('57adad53-8273-4167-82a4-cfb1bca3a392','ac8c8581-938c-45f1-9e89-229623531c09','extraklass 1'),('8676544e-8c96-4f1d-b009-4df4d34a5381','ac8c8581-938c-45f1-9e89-229623531c09','extraklass2'),('cdbdcb78-7fe3-4a70-828e-f01a35c45d2d','f7fabace-940a-4930-a45b-b77a3b5dc99a','BESTÄLLNING'),('7930c5fe-ccb7-4deb-be01-ea35831ea229','f7fabace-940a-4930-a45b-b77a3b5dc99a','Beslut'),('36e777e0-a004-4ec9-ab76-1eff05bc017b','f7fabace-940a-4930-a45b-b77a3b5dc99a','FrågaSvar');
/*!40000 ALTER TABLE `cassis_valuelistelements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cassis_valuelists`
--

DROP TABLE IF EXISTS `cassis_valuelists`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cassis_valuelists` (
  `objectId` char(36) NOT NULL,
  `listName` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `listDescription` varchar(255) NOT NULL DEFAULT '',
  PRIMARY KEY (`objectId`),
  UNIQUE KEY `listName` (`listName`),
  CONSTRAINT `cassis_valuelists_ibfk_1` FOREIGN KEY (`objectId`) REFERENCES `cassis_objects` (`objectId`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cassis_valuelists`
--

LOCK TABLES `cassis_valuelists` WRITE;
/*!40000 ALTER TABLE `cassis_valuelists` DISABLE KEYS */;
INSERT INTO `cassis_valuelists` VALUES ('1deb66b0-c72e-4dbd-ad5f-53a3f180817f','documentType','Dokumenttyp på dokument som laddas ned till Handling'),('4c599d00-e6ea-448d-abb7-c61b8f3dcbad','userRole','Användarroller'),('71bc5fb6-604b-4c73-9f64-f9189bba34d8','classification',''),('ac8c8581-938c-45f1-9e89-229623531c09','extraClass',''),('f7fabace-940a-4930-a45b-b77a3b5dc99a','recordType','Handlingstyper');
/*!40000 ALTER TABLE `cassis_valuelists` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cassis_valuelists_legacy`
--

DROP TABLE IF EXISTS `cassis_valuelists_legacy`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cassis_valuelists_legacy` (
  `listName` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `value` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  PRIMARY KEY (`listName`,`value`),
  CONSTRAINT `cassis_valuelists_legacy_chk_1` CHECK ((char_length(`value`) > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cassis_valuelists_legacy`
--

LOCK TABLES `cassis_valuelists_legacy` WRITE;
/*!40000 ALTER TABLE `cassis_valuelists_legacy` DISABLE KEYS */;
INSERT INTO `cassis_valuelists_legacy` VALUES ('classification','1.2.3'),('classification','2.3.4'),('extraClass','extraklass 1'),('extraClass','extraklass2'),('recordType','BESTÄLLNING'),('recordType','FrågaSvar');
/*!40000 ALTER TABLE `cassis_valuelists_legacy` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `test_messages`
--

DROP TABLE IF EXISTS `test_messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `test_messages` (
  `id` int NOT NULL,
  `message` varchar(255) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `test_messages`
--

LOCK TABLES `test_messages` WRITE;
/*!40000 ALTER TABLE `test_messages` DISABLE KEYS */;
INSERT INTO `test_messages` VALUES (1,'Hej från MySQL!');
/*!40000 ALTER TABLE `test_messages` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `valuelists`
--

DROP TABLE IF EXISTS `valuelists`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `valuelists` (
  `listName` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `value` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  PRIMARY KEY (`listName`,`value`),
  CONSTRAINT `valuelists_chk_1` CHECK ((char_length(`value`) > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `valuelists`
--

LOCK TABLES `valuelists` WRITE;
/*!40000 ALTER TABLE `valuelists` DISABLE KEYS */;
/*!40000 ALTER TABLE `valuelists` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-11-17 20:54:11
