---
title: "FAST-LIO2"
slug: "fast-lio2"
date: "2026-12-31"
createdAt: "2026-12-31T16:52:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - IMU
  - LIO
  - Odometry
  - Mapping
summary: "포인트와 로컬 평면을 직접 정합하는 반복 필터. ikd-Tree의 최근접점 검색, 복셀 샘플링과 영역 삭제."
---

**FAST-LIO2**는 현재 스캔의 포인트를 로컬 맵의 평면에 직접 맞추고, 센서가 이동할 때 바뀐 영역만 갱신한다. [Xu 외, IEEE T-RO 2022](https://doi.org/10.1109/TRO.2022.3141876)

<dl class="algorithm-io">
<dt>분류</dt><dd>직접 정합 기반 LiDAR·IMU 오도메트리와 매핑</dd>
<dt>입력</dt><dd>3D 포인트 클라우드와 포인트별 시각, IMU 각속도와 비력, 센서 간 보정값</dd>
<dt>출력</dt><dd>위치와 회전, 속도, IMU 바이어스, 로컬 포인트 클라우드 지도</dd>
</dl>

스캔 라인의 모양은 센서마다 다르다. 회전식 LiDAR의 측정 순서를 전제로 만든 특징점 선택 규칙은 같은 경로를 반복해 훑지 않는 센서에 그대로 적용하기 어렵다.

## 직접 정합

[FAST-LIO](/blog/fast-lio/)는 현재 스캔에서 모서리와 평면 특징을 먼저 고른다. FAST-LIO2에서는 스캔 라인의 특징 추출 단계를 생략하고, 지도에서 각 포인트 주변의 기하 구조를 구한다.

1. IMU로 스캔 끝의 자세를 예측하고, 포인트를 측정 시각에 따라 [같은 시각의 좌표계](/blog/lio/#scan-deskewing)로 옮긴다.
2. 스캔을 다운샘플링하고 예측 자세로 지도에 투영한다.
3. 각 포인트 주변의 가까운 지도 포인트를 찾아 평면을 맞춘다. 이웃이 부족하거나 평면을 안정적으로 구할 수 없는 대응은 제외한다.
4. 점과 평면 사이의 수직 거리를 관측 잔차로 사용한다. 반복 확장 칼만 필터로 자세를 보정한 뒤 지도에 추가할 포인트의 좌표를 다시 계산한다.

<figure class="post-figure post-figure--diagram">

![붉은색 스캔 포인트에서 지도 포인트로 추정한 회색 평면에 내린 수선](./fast-lio2-plane.png)

<figcaption>빨간 점에서 회색 평면까지 내린 수선의 길이가 잔차의 크기다. 점선 화살표는 평면의 법선 방향을 나타낸다. <a href="https://arxiv.org/pdf/2107.06829#page=5">Xu 외, 그림 2</a> 인용.</figcaption>
</figure>

직접 정합에서도 샘플링 간격은 중요하다. 간격이 크면 얇은 기둥이나 문틀 근처에 남는 포인트가 줄고, 좁히면 최근접점 검색과 잔차 계산이 늘어난다. [원 논문 IV장](https://arxiv.org/html/2107.06829#S4)

## ikd-Tree

매 스캔마다 지도에 포인트가 들어오고 나간다. [ikd-Tree](https://github.com/hku-mars/ikd-Tree)는 포인트를 추가하거나 지울 때 트리 일부를 고칠 수 있는 증분 k-d 트리다.

<figure class="post-figure post-figure--diagram">

![ikd-Tree의 한쪽으로 치우친 하위 트리를 배열로 펼친 뒤 다시 구성한 결과](./rebuild-tree.png)

<figcaption>검은 테두리 안의 파란 노드만 배열로 펼쳐 균형을 맞춘다. 주황색 노드의 연결은 유지된다. <a href="https://arxiv.org/pdf/2107.06829#page=9">Xu 외, 그림 4</a></figcaption>
</figure>

### 복셀 내 대표점

같은 복셀에 여러 포인트가 들어왔을 때의 다운샘플링 절차다.

- 복셀 경계 안에 있는 기존 포인트를 검색한다.
- 새 포인트까지 포함해 **복셀 중심에 가장 가까운 관측점**을 고른다.
- 선택한 포인트 하나를 남긴다. 한 위치에서 같은 벽을 반복 측정해도 해당 복셀의 포인트 수는 늘지 않는다.

[원 논문 알고리즘 3](https://arxiv.org/html/2107.06829#S5.SS3.SSS1) · [포인트 삽입 코드](https://github.com/hku-mars/FAST_LIO/blob/main/src/laserMapping.cpp#L409-L440)

### 지도 경계 이동

- **유지** — 센서 관측 범위가 로컬 맵 안에 들어오면 현재 경계를 유지한다.
- **이동** — 센서가 경계에 접근하면 진행 방향으로 지도 영역을 옮긴다. 이전 영역과 새 영역이 겹치는 부분은 재사용한다.
- **삭제** — 새 경계 밖에 남은 영역을 직육면체 단위로 삭제 표시한다. 트리의 균형이 깨지거나 삭제 표시가 많아지면 해당 하위 트리를 재구성한다.

<figure class="post-figure post-figure--diagram">

![LiDAR 관측 범위가 기존 로컬 맵의 우상단에 도달해 지도 영역을 옮기는 평면도](./fast-lio2-local-map.png)

<figcaption>오른쪽 (b)에서 파란 경계를 초록색 위치로 옮긴다. 이전 지도에서 왼쪽과 아래쪽의 주황색 띠에 속한 포인트만 제거한다. <a href="https://arxiv.org/pdf/2107.06829#page=6">Xu 외, 그림 3</a> 인용.</figcaption>
</figure>

로컬 맵의 범위는 다음 스캔의 정합 비용에 영향을 준다. 재방문한 곳에서 과거 궤적까지 수정하려면 [루프 클로저와 포즈 그래프 최적화](/blog/loop-closure/)가 추가로 필요하다.

[지도 경계 이동 코드](https://github.com/hku-mars/FAST_LIO/blob/main/src/laserMapping.cpp#L223-L257)

## 특징 추출 유무에 따른 위치 오차

저자들은 FAST-LIO2에 특징 추출을 다시 넣은 구성과 직접 정합을 비교했다. 아래는 [논문 표 IV](https://arxiv.org/html/2107.06829#S6.SS3)의 12개 시퀀스 중 세 구간이다. 직접 정합은 로컬 맵 한 변을 1,000 m로 설정한 결과다. 지표는 기준 궤적에 대한 위치 오차의 제곱평균제곱근(RMSE)이다.

<div class="post-compact-table">

| 시퀀스 | 특징 추출 | 직접 정합 |
| --- | ---: | ---: |
| utbm_10 | 22.59 m | 16.80 m |
| nclt_4 | 8.50 m | 8.71 m |
| liosam_1 | 7.85 m | 4.58 m |

</div>

`utbm_10`에서는 직접 정합의 오차가 5.79 m 작았고, `nclt_4`에서는 0.21 m 컸다. 각 시퀀스의 이동 거리가 달라 표의 절대 오차만으로 주행 환경의 난이도를 비교하기는 어렵다.

### 실내 비행

<figure class="post-figure">

![드론이 공중에서 회전한 실험 공간의 FAST-LIO2 포인트 클라우드와 현장 사진](./room-map.jpg)

<figcaption>드론의 공중회전 실험. 오른쪽 사진의 안전망과 그 뒤 실험대가 왼쪽 지도에서는 서로 다른 깊이에 놓여 있다. <a href="https://arxiv.org/pdf/2107.06829#page=16">Xu 외, 그림 10</a></figcaption>
</figure>

[LIO 방식 비교](/blog/lio/#추정-방식)
