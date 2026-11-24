import type { ReactNode } from 'react';
import React from 'react';

import type { TOption } from '@md-code/components/select';
import { Select } from '@md-code/components/select';
import { Pagination } from '@md-code/components/pagination';
import { SubTitle } from '@md-code/components/typography';

import { StyledHeaderCell } from './TableCels/styles.js';
import { Grid, PaginationContainer } from './styles.js';

interface HeaderColumn {
  text: string;
  align?: 'left' | 'center' | 'right';
  sort?: () => void;
  isSortable?: boolean;
}

type TTableContainerProps = {
  pagination?: {
    current: number;
    totalPages: number;
    changePage: (newPage: number) => void;
  };
  rowsPerPage?: {
    options: TOption[];
    current: number;
    changeElementsPerPage: (elementsPerPage: number) => void;
  };
  headerCols?: HeaderColumn[];
  colsTemplate: string;
  children: ReactNode;
};

const TableContainer = ({ children, headerCols, colsTemplate, pagination, rowsPerPage }: TTableContainerProps) => {
  const handleChangeRowsPerPage = (option: TOption | null) => {
    if (option) {
      rowsPerPage?.changeElementsPerPage(Number(option.value));
    }
  };


  return (
    <div>
      <Grid $colsTemplate={colsTemplate}>
        {/* Table Head */}
        {headerCols?.map(({ text, sort = () => { }, isSortable, align }) => (
          <StyledHeaderCell key={text} onClick={sort} $align={align} className="header-cell">
            <SubTitle>{text}</SubTitle>
            {isSortable && '⟠'}
          </StyledHeaderCell>
        ))}

        {/* Table Content (table cells will be here) */}
        {children}
      </Grid>

      {(pagination || rowsPerPage) && (
        <PaginationContainer>
          {/* Pagination with arrows */}
          {pagination && (
            <Pagination
              totalPages={pagination.totalPages}
              currentPage={pagination.current}
              onPageChange={(curr) => pagination.changePage(curr)}
            />
          )}

          {/* Dropdawn for selction rows per page */}
          {rowsPerPage && (
            <Select
              value={rowsPerPage.options[0]}
              options={rowsPerPage.options}
              onChange={handleChangeRowsPerPage}
            />
          )}
        </PaginationContainer>
      )}
    </div>
  );
};

export default TableContainer;
