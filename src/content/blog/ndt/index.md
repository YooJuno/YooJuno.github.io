---
title: "NDT (Normal Distributions Transform)"
slug: "ndt"
date: "2026-12-31"
createdAt: "2026-12-31T16:44:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - NDT
  - Registration
  - PCL
summary: "Argoverse 2의 동일한 세 스캔 쌍에 적용한 ICP와 3D NDT. 0.5 m, 1 m, 2 m 격자의 정합 오차 비교."
---

**NDT**는 기준 포인트 클라우드를 격자별 정규분포로 표현하고, 현재 스캔이 그 분포에 가장 잘 들어맞는 자세를 찾는다.

<dl class="algorithm-io">
<dt>분류</dt><dd>분포 기반 포인트 클라우드 정합 · 2D 또는 3D</dd>
<dt>입력</dt><dd>기준 포인트 클라우드, 현재 스캔, 초기 변환, 격자 크기</dd>
<dt>출력</dt><dd>현재 스캔을 기준 좌표계로 옮기는 회전과 이동</dd>
</dl>

![Argoverse 2의 동일한 모서리. 왼쪽 0.5 m 격자에서는 두 스캔이 어긋나고 오른쪽 1 m 격자에서는 모서리가 겹친다.](./alignment.png)

*Argoverse 2의 0.4초 간격 스캔을 PCL로 직접 정합한 결과. XY 평면에서 본 모습이다. 파란 점은 기준 스캔, 주황색 ×는 정합 후의 포인트다.*

차량이 X 방향으로 **1.298 m** 이동한 구간이다. 0.5 m 격자에서 추정한 X 이동은 **−0.115 m**, 1 m 격자에서는 **+1.293 m**였다. 두 실행 모두 PCL의 수렴 조건을 통과했다.

## 격자와 정규분포

[Biber·Straßer (2003)](https://doi.org/10.1109/IROS.2003.1249285)는 2D 레이저 스캔을 정합할 때 최근접점을 반복해서 찾는 비용을 줄이기 위해 기준 스캔을 격자별 확률분포로 바꿨다.

1. 기준 포인트 클라우드를 2D에서는 정사각형, 3D에서는 정육면체로 분할한다.
2. 셀마다 평균 위치 μ와 공분산 Σ를 구한다. 포인트가 부족한 셀은 제외한다.
3. 공분산의 작은 고윳값에 하한을 둔다. 모든 점이 한 평면에 있으면 법선 방향의 분산이 0에 가까워 역행렬 계산이 불안정해진다.

<figure class="post-figure">

![실내 레이저 스캔 원본과 동일한 공간의 NDT 셀별 공분산 타원체](./room-cells.png)

<figcaption>왼쪽은 실내 스캔, 오른쪽은 같은 공간을 셀별 분포로 표현한 결과다. 벽에 닿은 타원체는 벽면을 따라 납작하게 퍼진다. <a href="https://mdpi-res.com/d_attachment/remotesensing/remotesensing-09-00433/article_deploy/remotesensing-09-00433.pdf#page=6">Li 외, 그림 4</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

벽을 따라 찍힌 포인트는 벽과 평행한 방향으로 넓게, 수직 방향으로 좁게 퍼진다. 똑같이 10 cm 어긋나도 벽을 뚫고 들어가는 방향의 오차에 더 큰 비용이 붙는다.

<figure class="post-figure post-figure--diagram">

![벽 모서리를 포함한 NDT 격자와 셀에 속한 포인트의 공분산 타원](./cell-covariance.png)

<figcaption>왼쪽 위 셀의 타원은 세로로 길고 오른쪽 아래 셀은 가로로 길다. 두 벽이 만나는 셀에서는 한 방향으로 정렬되는 경향이 약하다. <a href="https://mdpi-res.com/d_attachment/remotesensing/remotesensing-09-00433/article_deploy/remotesensing-09-00433.pdf#page=6">Li 외, 그림 5</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

## 자세 추정

현재 포인트 p를 기준 좌표계로 옮긴 위치를 `q = Rp + t`로 두면, 각 분포에서 마할라노비스 거리의 제곱은 다음과 같다.

**d² = (q − μ)ᵀ Σ⁻¹ (q − μ)**

- [Point-to-point ICP](/blog/icp/)는 현재 포인트와 가장 가까운 기준 포인트 사이의 거리를 줄인다.
- PCL의 NDT는 주변 셀에서 `exp(−c·d²/2)`에 비례하는 점수를 합산한다. 분포 중심에 가깝고 분산이 큰 방향일수록 높은 점수를 받는다.
- 점수의 기울기와 헤시안으로 뉴턴 방향을 구하고, More–Thuente 선 탐색으로 갱신 폭을 정한다. [PCL 1.15.1 구현](https://github.com/PointCloudLibrary/pcl/blob/pcl-1.15.1/registration/include/pcl/registration/impl/ndt.hpp)

2D에서 추정하는 값은 X·Y·요, 3D에서는 X·Y·Z·롤·피치·요다. 글 첫머리의 Argoverse 2 그림은 3D 정합 결과를 위에서 본 것이다.

## 광산 터널의 정합 실험

[Magnusson 외 (2009)](https://doi.org/10.1109/ROBOT.2009.5152538)는 광산 터널에서 얻은 3D 스캔 한 쌍의 초기 X, Y, 요를 바꿔 가며 정합 성공률을 측정했다. 삼선형 보간은 이웃한 최대 8개 격자의 점수를 섞어 격자 경계에서 점수의 불연속을 줄인다.

- **위치와 회전**　논문의 엄격한 이동 허용 기준에서 ICP 13%, NDT 37%, 삼선형 보간 NDT 95%가 정합에 성공했다.
- **회전만 평가**　ICP 95%, NDT 89%, 삼선형 보간 NDT 95%였다. ICP는 방향을 맞춰도 터널을 따라 이동한 거리를 잘못 추정한 사례가 많았다. [그림 7·8](https://citeseerx.ist.psu.edu/document?doi=0185f6fb7a7a7859daf8ae326b485e9891a7461d&repid=rep1&type=pdf#page=5)

## Argoverse 2 비교

아래는 PCL 1.15.1의 3D NDT로 격자 크기를 바꿔 직접 비교한 결과다. [ICP 실험](/blog/icp/)과 같은 교차로에서 첫 스캔에 각각 1·4·10프레임 뒤의 스캔을 맞췄다. 매번 단위 변환에서 시작하고 이전 결과는 넘기지 않았다.

- **공통** — 상단 LiDAR 기준 수평 거리 3–35 m, 높이 −1.25–3 m, 0.20 m 복셀로 샘플링, 최대 60회
- **ICP** — point-to-point, 대응 거리 상한 1.5 m
- **NDT** — PCL 1.15.1, 셀당 최소 6점, 최대 스텝 0.2, 변환 허용 오차 10⁻⁵

아래 값은 추정 이동 벡터와 기준 이동 벡터의 차이를 3차원 거리로 계산한 값이다. 단위는 m다.

<div class="post-compact-table">

| 방법 | 0.1초 | 0.4초 | 1.0초 |
| --- | ---: | ---: | ---: |
| ICP | 0.0027 | 0.0345 | 2.6087 |
| NDT 0.5 m | 0.0038 | 1.4134 | 3.6890 |
| NDT 1 m | 0.0037 | 0.0069 | 3.5674 |
| NDT 2 m | 0.0012 | 0.0063 | 3.4178 |

</div>

- **0.4초** — 0.5 m 격자의 회전 오차는 0.138°에 그쳤지만 이동 오차는 1.41 m였다. 회전만 보면 그림 왼쪽의 정합 실패를 놓친다.
- **1.0초** — 기준 X 이동량이 3.425 m로 커지자 네 설정 모두 위치 오차가 2.6 m를 넘었다. 1 m 격자도 X 이동을 −0.141 m로 추정했다.

세 쌍 모두 시작점은 같고 스캔 간격만 다르다. 연속 주행에서는 직전 움직임으로 초기 자세를 예측하거나, 큰 격자에서 얻은 결과로 작은 격자의 탐색을 시작할 수 있다.

## 재현

[비교 코드 다운로드](/content/downloads/blog/ndt/example.zip) · NumPy, SciPy, PyArrow, PCL 1.15.1

```bash
c++ -std=c++17 -O2 ndt.cpp -o ndt $(pkg-config --cflags --libs pcl_registration)
python compare.py /data/val/04994d08-156c-3018-9717-ba0e29be8153
```

센서 보정값으로 원점을 맞추고, 데이터셋의 자차 자세는 정합이 끝난 뒤 오차 계산에만 썼다.

[3D NDT, Magnusson](https://www.diva-portal.org/smash/get/diva2%3A276162/FULLTEXT02.pdf) · [PCL 튜토리얼](https://pointclouds.org/documentation/tutorials/normal_distributions_transform.html) · [Argoverse 2 Sensor, Wilson 외](https://www.argoverse.org/av2) · [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
